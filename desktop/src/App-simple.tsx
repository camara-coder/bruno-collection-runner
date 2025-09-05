import React, { useState, useEffect } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import { Play, CheckCircle, XCircle, AlertTriangle, FolderOpen } from 'lucide-react';

interface Collection {
  name: string;
  path: string;
  version: string;
}

interface RunResult {
  success: boolean;
  output?: string;
  error?: string;
}

// Declare global electronAPI
declare global {
  interface Window {
    electronAPI: {
      checkBrunoCLI: () => Promise<{ available: boolean; error?: string }>;
      listCollections: (customPath?: string) => Promise<{ collections: Collection[]; error?: string }>;
      selectCollectionsFolder: () => Promise<{ canceled?: boolean; path?: string; collections?: Collection[]; error?: string }>;
      runCollection: (options: {
        collectionPath: string;
        environment?: string;
        iterations?: number;
      }) => Promise<RunResult>;
    };
  }
}

export default function App() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [brunoCLIAvailable, setBrunoCLIAvailable] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [iterations, setIterations] = useState(1);
  const [environment, setEnvironment] = useState('');
  const [loading, setLoading] = useState(true);
  const [collectionsFolder, setCollectionsFolder] = useState<string>('');

  // Load data on startup
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async (customPath?: string) => {
    setLoading(true);
    
    try {
      // Check Bruno CLI
      const cliResult = await window.electronAPI.checkBrunoCLI();
      setBrunoCLIAvailable(cliResult.available);
      
      if (!cliResult.available) {
        toast.error(`Bruno CLI not available: ${cliResult.error || 'Unknown error'}`);
      } else {
        toast.success('Bruno CLI is available!');
      }
      
      // Load collections (with optional custom path)
      const collectionsResult = await window.electronAPI.listCollections(customPath);
      if (collectionsResult.error) {
        toast.error(`Error loading collections: ${collectionsResult.error}`);
        setCollections([]);
      } else {
        setCollections(collectionsResult.collections);
        if (collectionsResult.collections.length === 0) {
          if (customPath) {
            toast('No Bruno collections found in the selected folder');
          } else {
            toast('No collections found in ~/Documents/bruno or ~/OneDrive/Documents/bruno');
          }
        } else {
          toast.success(`Found ${collectionsResult.collections.length} collections`);
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load application data');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectFolder = async () => {
    try {
      const result = await window.electronAPI.selectCollectionsFolder();
      
      if (result.canceled) {
        return; // User canceled the dialog
      }
      
      if (result.error) {
        toast.error(`Error selecting folder: ${result.error}`);
        return;
      }
      
      if (result.path) {
        setCollectionsFolder(result.path);
        // Update collections with the new folder
        if (result.collections) {
          setCollections(result.collections);
          if (result.collections.length === 0) {
            toast('No Bruno collections found in the selected folder');
          } else {
            toast.success(`Found ${result.collections.length} collections in ${result.path}`);
          }
        }
      }
    } catch (error) {
      console.error('Error selecting folder:', error);
      toast.error('Failed to select folder');
    }
  };

  const handleRunCollection = async () => {
    if (!selectedCollection) {
      toast.error('Please select a collection first');
      return;
    }

    if (!brunoCLIAvailable) {
      toast.error('Bruno CLI is not available');
      return;
    }

    setIsRunning(true);
    setRunResult(null);

    try {
      toast('Starting collection execution...');
      
      const result = await window.electronAPI.runCollection({
        collectionPath: selectedCollection.path,
        environment: environment || undefined,
        iterations: iterations
      });

      setRunResult(result);
      
      if (result.success) {
        toast.success('Collection executed successfully!');
      } else {
        toast.error(`Collection execution failed: ${result.error}`);
      }
    } catch (error: any) {
      console.error('Error running collection:', error);
      toast.error(`Failed to run collection: ${error.message}`);
      setRunResult({
        success: false,
        error: error.message
      });
    } finally {
      setIsRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading Bruno Collection Runner...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <Toaster position="top-right" />
      
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Bruno Collection Runner</h1>
        
        {/* Status Bar */}
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="flex items-center">
                {brunoCLIAvailable ? (
                  <CheckCircle className="h-5 w-5 text-green-500 mr-2" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-500 mr-2" />
                )}
                <span className="text-sm text-gray-600">
                  Bruno CLI: {brunoCLIAvailable ? 'Available' : 'Unavailable'}
                </span>
              </div>
              
              <div className="flex items-center">
                <AlertTriangle className="h-5 w-5 text-blue-500 mr-2" />
                <span className="text-sm text-gray-600">
                  Collections: {collections.length}
                </span>
              </div>
            </div>
            
            <div className="flex space-x-2">
              <button
                onClick={handleSelectFolder}
                className="flex items-center px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              >
                <FolderOpen className="h-4 w-4 mr-1" />
                Select Folder
              </button>
              <button
                onClick={() => loadData()}
                className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                Refresh
              </button>
            </div>
          </div>
          
          {/* Current Collections Folder */}
          {collectionsFolder && (
            <div className="mt-3 pt-3 border-t border-gray-200">
              <div className="flex items-center">
                <FolderOpen className="h-4 w-4 text-gray-500 mr-2" />
                <span className="text-sm text-gray-600">
                  Collections folder: <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">{collectionsFolder}</span>
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column - Configuration */}
          <div className="space-y-6">
            {/* Collection Selection */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Select Collection</h3>
              
              {collections.length === 0 ? (
                <p className="text-gray-500 text-sm">
                  No collections found. Make sure you have Bruno collections in your Documents/bruno folder.
                </p>
              ) : (
                <div className="space-y-2">
                  {collections.map((collection) => (
                    <label
                      key={collection.path}
                      className="flex items-center p-3 border rounded-lg cursor-pointer hover:bg-gray-50"
                    >
                      <input
                        type="radio"
                        name="collection"
                        value={collection.path}
                        checked={selectedCollection?.path === collection.path}
                        onChange={() => setSelectedCollection(collection)}
                        className="mr-3"
                      />
                      <div>
                        <div className="font-medium text-gray-900">{collection.name}</div>
                        <div className="text-sm text-gray-500">{collection.path}</div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Execution Settings */}
            {selectedCollection && (
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Execution Settings</h3>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Iterations
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={iterations}
                      onChange={(e) => setIterations(parseInt(e.target.value) || 1)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Environment (optional)
                    </label>
                    <input
                      type="text"
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value)}
                      placeholder="e.g., production, staging"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Run Button */}
            {selectedCollection && (
              <div className="bg-white rounded-lg shadow p-6">
                <button
                  onClick={handleRunCollection}
                  disabled={isRunning || !brunoCLIAvailable}
                  className={`w-full flex items-center justify-center px-4 py-3 border border-transparent text-sm font-medium rounded-md shadow-sm text-white ${
                    isRunning || !brunoCLIAvailable
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500'
                  }`}
                >
                  {isRunning ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      Run Collection
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Right Column - Results */}
          <div>
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Execution Results</h3>
              
              {runResult ? (
                <div className="space-y-4">
                  <div className={`p-3 rounded-lg ${
                    runResult.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
                  }`}>
                    <div className="flex items-center mb-2">
                      {runResult.success ? (
                        <CheckCircle className="h-5 w-5 text-green-500 mr-2" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-500 mr-2" />
                      )}
                      <span className={`font-medium ${
                        runResult.success ? 'text-green-800' : 'text-red-800'
                      }`}>
                        {runResult.success ? 'Success' : 'Failed'}
                      </span>
                    </div>
                  </div>
                  
                  {runResult.output && (
                    <div>
                      <h4 className="font-medium text-gray-900 mb-2">Output:</h4>
                      <pre className="bg-gray-50 p-3 rounded-lg text-sm overflow-auto max-h-96 whitespace-pre-wrap">
                        {runResult.output}
                      </pre>
                    </div>
                  )}
                  
                  {runResult.error && (
                    <div>
                      <h4 className="font-medium text-red-800 mb-2">Error:</h4>
                      <pre className="bg-red-50 p-3 rounded-lg text-sm overflow-auto max-h-96 whitespace-pre-wrap text-red-700">
                        {runResult.error}
                      </pre>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-gray-500 text-center py-8">
                  No execution results yet. Run a collection to see results here.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
