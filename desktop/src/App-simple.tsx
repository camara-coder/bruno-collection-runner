import React, { useState, useEffect } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import { Play, CheckCircle, XCircle, AlertTriangle, FolderOpen, Settings, FileText, BarChart3 } from 'lucide-react';

interface Request {
  name: string;
  method: string;
  url: string;
  file: string;
  folder: string;
  path: string;
}

interface Collection {
  name: string;
  path: string;
  version: string;
  requests?: Request[];
  requestCount?: number;
}

interface RunResult {
  success: boolean;
  output?: string;
  error?: string;
  reportPath?: string;
  reportHtml?: string;
}

// Declare global electronAPI
declare global {
  interface Window {
    electronAPI: {
      checkBrunoCLI: () => Promise<{ available: boolean; error?: string }>;
      listCollections: (customPath?: string) => Promise<{ collections: Collection[]; error?: string }>;
      selectCollectionsFolder: () => Promise<{ canceled?: boolean; path?: string; collections?: Collection[]; error?: string }>;
      selectDataFile: () => Promise<{ canceled?: boolean; path?: string; type?: 'csv' | 'json'; error?: string }>;
      runCollection: (options: {
        collectionPath: string;
        environment?: string;
        iterations?: number;
        selectedRequests?: string[];
        dataFilePath?: string;
        dataFileType?: 'csv' | 'json';
      }) => Promise<RunResult>;
    };
  }
}

// Utility function to truncate long paths for better UI display
const truncatePath = (path: string, maxLength: number = 50): string => {
  if (path.length <= maxLength) return path;
  
  const parts = path.split(/[/\\]/);
  if (parts.length <= 2) return path;
  
  // Show first part (drive/root) and last 2 parts
  const start = parts[0];
  const end = parts.slice(-2).join('/');
  return `${start}/.../${end}`;
};

// Utility function to get a nice display name for collections folder
const getFolderDisplayName = (path: string): string => {
  if (path.includes('OneDrive')) return '📁 OneDrive/Documents/bruno';
  if (path.includes('Documents')) return '📁 Documents/bruno';
  return `📁 ${truncatePath(path, 40)}`;
};

// Utility function to clean up URLs and remove any JSON artifacts
const cleanupUrl = (url: string): string => {
  if (!url) return 'No URL specified';
  
  // Remove any trailing brackets, braces, or other artifacts
  let cleaned = url.replace(/[{}[\]]+$/, '').trim();
  
  // Remove any leading/trailing whitespace and artifacts
  cleaned = cleaned.replace(/^[{}[\]]+/, '').replace(/[{}[\]]+$/, '').trim();
  
  // If it's just artifacts or empty, return placeholder
  if (!cleaned || /^[{}[\]]*$/.test(cleaned)) {
    return 'No URL specified';
  }
  
  return cleaned;
};

export default function App() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [selectedRequests, setSelectedRequests] = useState<Set<string>>(new Set());
  const [brunoCLIAvailable, setBrunoCLIAvailable] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [iterations, setIterations] = useState(1);
  const [environment, setEnvironment] = useState('');
  const [loading, setLoading] = useState(true);
  const [collectionsFolder, setCollectionsFolder] = useState<string>('');
  const [dataFile, setDataFile] = useState<{path: string, type: 'csv' | 'json'} | null>(null);
  const [activeTab, setActiveTab] = useState<'setup' | 'results'>('setup');
  const [showHtmlReport, setShowHtmlReport] = useState(false);

  // Generate the Bruno CLI command preview
  const generateCommandPreview = () => {
    if (!selectedCollection) return '';
    
    let cmd = 'bru run';
    
    // Add collection path (simplified for display)
    const collectionName = selectedCollection.name;
    cmd += ` "${collectionName}"`;
    
    // Add environment if specified
    if (environment.trim()) {
      cmd += ` --env ${environment}`;
    }
    
    // Add iteration count if > 1
    if (iterations > 1) {
      cmd += ` --iteration-count ${iterations}`;
    }
    
    // Add data file if selected
    if (dataFile) {
      const fileName = dataFile.path.split(/[/\\]/).pop();
      if (dataFile.type === 'csv') {
        cmd += ` --csv-file-path "${fileName}"`;
      } else if (dataFile.type === 'json') {
        cmd += ` --json-file-path "${fileName}"`;
      }
    }
    
    // Add HTML reporter
    cmd += ' --reporter-html report.html';
    
    return cmd;
  };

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

  // Handle request selection
  const handleRequestToggle = (requestPath: string) => {
    const newSelected = new Set(selectedRequests);
    if (newSelected.has(requestPath)) {
      newSelected.delete(requestPath);
    } else {
      newSelected.add(requestPath);
    }
    setSelectedRequests(newSelected);
  };

  // Select all requests in current collection
  const handleSelectAllRequests = () => {
    if (!selectedCollection?.requests) return;
    
    const allRequestPaths = new Set(selectedCollection.requests.map(req => req.path));
    setSelectedRequests(allRequestPaths);
  };

  // Clear all selected requests
  const handleClearAllRequests = () => {
    setSelectedRequests(new Set());
  };

  // Reset selected requests when collection changes
  const handleCollectionChange = (collection: Collection) => {
    setSelectedCollection(collection);
    setSelectedRequests(new Set()); // Clear selections when switching collections
    setRunResult(null); // Clear previous results
  };

  // Handle data file selection
  const handleSelectDataFile = async () => {
    try {
      const result = await window.electronAPI.selectDataFile();
      
      if (result.canceled) {
        return; // User canceled the dialog
      }
      
      if (result.error) {
        toast.error(`Error selecting data file: ${result.error}`);
        return;
      }
      
      if (result.path && result.type) {
        setDataFile({ path: result.path, type: result.type });
        toast.success(`Selected ${result.type.toUpperCase()} data file: ${result.path.split(/[/\\]/).pop()}`);
      }
    } catch (error) {
      console.error('Error selecting data file:', error);
      toast.error('Failed to select data file');
    }
  };

  // Clear selected data file
  const handleClearDataFile = () => {
    setDataFile(null);
    toast('Data file cleared');
  };

  const handleRunCollection = async () => {
    if (!selectedCollection) {
      toast.error('Please select a collection first');
      return;
    }

    if (selectedRequests.size === 0) {
      toast.error('Please select at least one request to execute');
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
      
      // Get the selected request file paths
      const selectedRequestPaths = Array.from(selectedRequests);
      
      const result = await window.electronAPI.runCollection({
        collectionPath: selectedCollection.path,
        environment: environment || undefined,
        iterations: iterations,
        selectedRequests: selectedRequestPaths,
        dataFilePath: dataFile?.path,
        dataFileType: dataFile?.type
      });

      setRunResult(result);
      
      // Auto-show HTML report if available (especially useful for failed tests)
      if (result.reportHtml) {
        setShowHtmlReport(true);
        setActiveTab('results');
      }
      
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <Toaster position="top-right" />
      
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Bruno Collection Runner</h1>
          <p className="text-gray-600">Execute and monitor your Bruno API collections with ease</p>
        </div>
        
        {/* Status Bar */}
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6 mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <div className="flex items-center">
                {brunoCLIAvailable ? (
                  <CheckCircle className="h-6 w-6 text-green-500 mr-3" />
                ) : (
                  <XCircle className="h-6 w-6 text-red-500 mr-3" />
                )}
                <div>
                  <span className="text-sm font-medium text-gray-900">
                    Bruno CLI: {brunoCLIAvailable ? 'Available' : 'Unavailable'}
                  </span>
                  <p className="text-xs text-gray-500">
                    {brunoCLIAvailable ? 'Ready to execute collections' : 'Please install Bruno CLI'}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center">
                <AlertTriangle className="h-6 w-6 text-blue-500 mr-3" />
                <div>
                  <span className="text-sm font-medium text-gray-900">
                    Collections: {collections.length}
                  </span>
                  <p className="text-xs text-gray-500">
                    {collections.length > 0 ? 'Collections loaded' : 'No collections found'}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="flex space-x-3">
              <button
                onClick={handleSelectFolder}
                className="flex items-center px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
              >
                <FolderOpen className="h-4 w-4 mr-2" />
                Select Folder
              </button>
              <button
                onClick={() => loadData()}
                className="flex items-center px-4 py-2 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors shadow-sm"
              >
                Refresh
              </button>
            </div>
          </div>
          
          {/* Current Collections Folder */}
          {collectionsFolder && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center">
                <span className="text-sm text-gray-600">
                  📂 Collections from: <span className="font-medium text-gray-800">{getFolderDisplayName(collectionsFolder)}</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
          {/* Tab Navigation */}
          <div className="border-b border-gray-200 bg-gray-50">
            <nav className="flex space-x-8 px-6">
              <button
                onClick={() => setActiveTab('setup')}
                className={`py-4 px-2 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === 'setup'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <Settings className="h-4 w-4 inline mr-2" />
                Setup & Execute
              </button>
              <button
                onClick={() => setActiveTab('results')}
                className={`py-4 px-2 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === 'results'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                disabled={!runResult}
              >
                <BarChart3 className="h-4 w-4 inline mr-2" />
                Results {runResult && `(${runResult.success ? 'Success' : 'Failed'})`}
              </button>
            </nav>
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'setup' ? (
              <div className="space-y-8">
                {/* Left Column - Configuration */}
                <div className="space-y-6">
            {/* Collection Selection */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">📚 Select Collection</h3>
              
              {collections.length === 0 ? (
                <p className="text-gray-500 text-sm">
                  No collections found. Make sure you have Bruno collections in your Documents/bruno folder.
                </p>
              ) : (
                <div className="space-y-2">
                  {collections.map((collection) => (
                    <label
                      key={collection.path}
                      className={`flex items-center p-4 border-2 rounded-lg cursor-pointer transition-all duration-200 ${
                        selectedCollection?.path === collection.path 
                          ? 'border-blue-500 bg-blue-50 shadow-md' 
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="collection"
                        value={collection.path}
                        checked={selectedCollection?.path === collection.path}
                        onChange={() => handleCollectionChange(collection)}
                        className="mr-4 h-4 w-4 text-blue-600"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-gray-900 truncate">{collection.name}</div>
                          {collection.requestCount !== undefined && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 ml-2 flex-shrink-0">
                              {collection.requestCount} request{collection.requestCount !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-gray-500 truncate mt-1" title={collection.path}>
                          {truncatePath(collection.path)}
                        </div>
                        <div className="text-xs text-gray-400 mt-1">
                          v{collection.version}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Request List */}
            {selectedCollection && selectedCollection.requests && selectedCollection.requests.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">
                    📋 Select Requests to Execute
                  </h3>
                  <span className="text-sm text-gray-500">
                    {selectedRequests.size} of {selectedCollection.requests.length} selected
                  </span>
                </div>

                {/* Selection Controls */}
                <div className="flex items-center space-x-3 mb-4 pb-3 border-b border-gray-200">
                  <button
                    onClick={handleSelectAllRequests}
                    className="text-sm text-blue-600 hover:text-blue-800 font-medium"
                  >
                    ✅ Select All
                  </button>
                  <span className="text-gray-300">|</span>
                  <button
                    onClick={handleClearAllRequests}
                    className="text-sm text-gray-600 hover:text-gray-800 font-medium"
                  >
                    ❌ Clear All
                  </button>
                </div>
                
                <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
                  {selectedCollection.requests.map((request, index) => (
                    <div 
                      key={`${request.path}-${index}`} 
                      className={`flex items-start p-3 rounded-lg border-2 transition-all duration-200 cursor-pointer ${
                        selectedRequests.has(request.path)
                          ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-300 shadow-sm'
                          : 'bg-gradient-to-r from-gray-50 to-gray-100 border-gray-200 hover:shadow-sm'
                      }`}
                      onClick={() => handleRequestToggle(request.path)}
                    >
                      <div className="flex items-center mr-3">
                        <input
                          type="checkbox"
                          checked={selectedRequests.has(request.path)}
                          onChange={() => handleRequestToggle(request.path)}
                          className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-3 mb-2">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide ${
                            request.method === 'GET' ? 'bg-green-100 text-green-700 border border-green-200' :
                            request.method === 'POST' ? 'bg-blue-100 text-blue-700 border border-blue-200' :
                            request.method === 'PUT' ? 'bg-orange-100 text-orange-700 border border-orange-200' :
                            request.method === 'DELETE' ? 'bg-red-100 text-red-700 border border-red-200' :
                            request.method === 'PATCH' ? 'bg-purple-100 text-purple-700 border border-purple-200' :
                            'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}>
                            {request.method}
                          </span>
                          <span className="font-medium text-gray-900 truncate">{request.name}</span>
                        </div>
                        {request.folder !== 'root' && (
                          <div className="text-xs text-gray-500 flex items-center">
                            <FolderOpen className="h-3 w-3 mr-1" />
                            {request.folder}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="mt-4 pt-3 border-t border-gray-200">
                  <p className="text-xs text-gray-500 text-center">
                    💡 Only selected requests will be executed when you run the collection
                  </p>
                </div>
              </div>
            )}

            {/* Execution Settings */}
            {selectedCollection && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">⚙️ Execution Settings</h3>
                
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

                  {/* Data File Selection */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      📊 Data File (optional)
                    </label>
                    {dataFile ? (
                      <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center space-x-2">
                          <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                            dataFile.type === 'csv' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                          }`}>
                            {dataFile.type.toUpperCase()}
                          </span>
                          <span className="text-sm text-gray-700 truncate" title={dataFile.path}>
                            {dataFile.path.split(/[/\\]/).pop()}
                          </span>
                        </div>
                        <button
                          onClick={handleClearDataFile}
                          className="text-red-600 hover:text-red-800 text-sm font-medium"
                        >
                          ✕ Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={handleSelectDataFile}
                        className="w-full flex items-center justify-center px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-gray-400 hover:text-gray-700 transition-colors"
                      >
                        <span className="mr-2">📁</span>
                        Select CSV or JSON file
                      </button>
                    )}
                    <p className="text-xs text-gray-500 mt-1">
                      💡 Use CSV/JSON files to run requests with different data sets
                    </p>
                  </div>
                </div>
              </div>
            )}

                {/* Command Preview */}
                {selectedCollection && selectedRequests.size > 0 && (
                  <div className="bg-gray-900 rounded-lg border border-gray-700 p-4 font-mono text-sm">
                    <div className="flex items-center mb-2">
                      <div className="w-3 h-3 rounded-full bg-red-500 mr-2"></div>
                      <div className="w-3 h-3 rounded-full bg-yellow-500 mr-2"></div>
                      <div className="w-3 h-3 rounded-full bg-green-500 mr-4"></div>
                      <span className="text-gray-400 text-xs font-sans">Command Preview</span>
                    </div>
                    <div className="bg-black rounded p-3 border border-gray-800">
                      <div className="flex items-start">
                        <span className="text-green-400 mr-2 flex-shrink-0">$</span>
                        <span className="text-green-300 break-all">{generateCommandPreview()}</span>
                      </div>
                      <div className="text-gray-500 text-xs mt-2 font-sans">
                        📁 Will execute {selectedRequests.size} selected request{selectedRequests.size !== 1 ? 's' : ''}
                        {dataFile && ` with ${dataFile.type.toUpperCase()} data`}
                        {iterations > 1 && ` (${iterations} iterations)`}
                      </div>
                    </div>
                  </div>
                )}

                {/* Run Button */}
                {selectedCollection && (
                  <div className="bg-white rounded-lg shadow p-6">
                    <button
                      onClick={() => {
                        handleRunCollection();
                        if (!isRunning && brunoCLIAvailable && selectedRequests.size > 0) {
                          setActiveTab('results');
                        }
                      }}
                      disabled={isRunning || !brunoCLIAvailable || selectedRequests.size === 0}
                      className={`w-full flex items-center justify-center px-6 py-4 border border-transparent text-base font-semibold rounded-lg shadow-lg text-white transform transition-all duration-200 ${
                        isRunning || !brunoCLIAvailable || selectedRequests.size === 0
                          ? 'bg-gray-400 cursor-not-allowed'
                          : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500'
                      }`}
                    >
                      {isRunning ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                          🚀 Running...
                        </>
                      ) : (
                        <>
                          <Play className="h-5 w-5 mr-2" />
                          {selectedRequests.size === 0 
                            ? '⚠️ Select Requests First' 
                            : `▶️ Run ${selectedRequests.size} Request${selectedRequests.size !== 1 ? 's' : ''}`
                          }
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              </div>
            ) : (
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

                    {(runResult.output || runResult.reportHtml) && (
                      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <div className="border-b border-gray-200 bg-gray-50">
                          <nav className="flex">
                            {runResult.reportHtml && (
                              <button
                                onClick={() => setShowHtmlReport(true)}
                                className={`flex-1 py-4 px-6 text-sm font-medium transition-colors ${
                                  showHtmlReport
                                    ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-500'
                                    : 'text-gray-500 hover:text-gray-700'
                                }`}
                              >
                                <BarChart3 className="h-4 w-4 inline mr-2" />
                                📊 HTML Report
                              </button>
                            )}
                            {runResult.output && (
                              <button
                                onClick={() => setShowHtmlReport(false)}
                                className={`flex-1 py-4 px-6 text-sm font-medium transition-colors ${
                                  !showHtmlReport
                                    ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-500'
                                    : 'text-gray-500 hover:text-gray-700'
                                }`}
                              >
                                <FileText className="h-4 w-4 inline mr-2" />
                                📄 Raw Output
                              </button>
                            )}
                          </nav>
                        </div>
                        
                        <div className="p-6">
                          {showHtmlReport && runResult.reportHtml ? (
                            <div>
                              <h4 className="font-semibold text-gray-900 mb-4 text-lg flex items-center">
                                <BarChart3 className="h-5 w-5 mr-2 text-blue-600" />
                                Interactive HTML Report
                              </h4>
                              <div className="border-2 border-gray-200 rounded-xl overflow-hidden">
                                <iframe
                                  title="Bruno HTML Report"
                                  srcDoc={runResult.reportHtml}
                                  sandbox="allow-same-origin allow-scripts allow-forms"
                                  className="w-full h-[700px]"
                                />
                              </div>
                            </div>
                          ) : runResult.output ? (
                            <div>
                              <h4 className="font-semibold text-gray-900 mb-4 text-lg flex items-center">
                                <FileText className="h-5 w-5 mr-2 text-gray-600" />
                                Raw CLI Output
                              </h4>
                              <div className="bg-gray-900 rounded-xl p-4">
                                <pre className="text-green-400 text-sm font-mono overflow-auto max-h-96 whitespace-pre-wrap">
                                  {runResult.output}
                                </pre>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {runResult.error && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-6">
                        <h4 className="font-semibold text-red-800 mb-4 text-lg flex items-center">
                          <XCircle className="h-5 w-5 mr-2" />
                          Error Details
                        </h4>
                        <div className="bg-red-900 rounded-lg p-4">
                          <pre className="text-red-200 text-sm font-mono overflow-auto max-h-64 whitespace-pre-wrap">
                            {runResult.error}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="bg-gray-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6">
                      <BarChart3 className="h-10 w-10 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-medium text-gray-900 mb-2">No Results Yet</h3>
                    <p className="text-gray-600 mb-6">
                      Execute a collection to see detailed results and reports here.
                    </p>
                    <button
                      onClick={() => setActiveTab('setup')}
                      className="inline-flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      <Settings className="h-4 w-4 mr-2" />
                      Go to Setup
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
