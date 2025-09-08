const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload-simple.js')
    }
  });

  // Try to load from different ports where Vite might be running
  const tryPorts = [5173, 5174, 5175, 5176];
  let loaded = false;
  
  for (const port of tryPorts) {
    try {
      const http = require('http');
      // Quick check if port is available
      await new Promise((resolve, reject) => {
        const req = http.get(`http://localhost:${port}`, (res) => {
          resolve(res);
        });
        req.on('error', reject);
        req.setTimeout(1000, () => req.abort());
      });
      
      await mainWindow.loadURL(`http://localhost:${port}`);
      console.log(`✅ Loaded from port ${port}`);
      loaded = true;
      break;
    } catch (error) {
      console.log(`❌ Port ${port} not available, trying next...`);
    }
  }
  
  if (!loaded) {
    console.error('❌ Could not connect to Vite dev server on any port');
    // Fallback to port 5173
    mainWindow.loadURL('http://localhost:5173');
  }
  
  // Open DevTools in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Simple function to run Bruno CLI commands
function runBrunoCommand(args) {
  return new Promise((resolve, reject) => {
    console.log('🔥 Running Bruno command:', 'bru', args.join(' '));
    
    const process = spawn('bru', args, {
      stdio: 'pipe',
      shell: true,
      cwd: args.includes('run') ? args[args.indexOf('run') + 1] : undefined
    });

    let stdout = '';
    let stderr = '';

    process.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    process.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    process.on('close', (code) => {
      console.log('✅ Bruno command completed with code:', code);
      console.log('📤 Stdout:', stdout);
      if (stderr) console.log('📥 Stderr:', stderr);
      
      if (code === 0) {
        resolve({ stdout, stderr, code });
      } else {
        reject(new Error(`Bruno CLI failed with code ${code}: ${stderr || stdout}`));
      }
    });

    process.on('error', (error) => {
      console.error('❌ Bruno command error:', error);
      reject(error);
    });
  });
}

// Function to scan for .bru files and extract request information
function findRequestsInCollection(collectionPath) {
  const requests = [];
  
  function scanDirectory(dirPath, relativePath = '') {
    try {
      const items = fs.readdirSync(dirPath);
      
      for (const item of items) {
        const itemPath = path.join(dirPath, item);
        const stat = fs.statSync(itemPath);
        
        if (stat.isDirectory()) {
          // Recursively scan subdirectories
          scanDirectory(itemPath, path.join(relativePath, item));
        } else if (item.endsWith('.bru')) {
          // Parse .bru file to extract request info
          try {
            const content = fs.readFileSync(itemPath, 'utf8');
            const requestInfo = parseBruFile(content, item, relativePath);
            if (requestInfo) {
              requests.push(requestInfo);
            }
          } catch (error) {
            console.error(`Error reading .bru file ${itemPath}:`, error);
          }
        }
      }
    } catch (error) {
      console.error(`Error scanning directory ${dirPath}:`, error);
    }
  }
  
  scanDirectory(collectionPath);
  return requests;
}

// Function to parse a .bru file and extract basic request information
function parseBruFile(content, fileName, folderPath) {
  try {
    const lines = content.split('\n');
    let method = 'GET';
    let url = '';
    let name = fileName.replace('.bru', '');
    let inMetaSection = false;
    
    // Parse the .bru file structure more carefully
    for (const line of lines) {
      const trimmed = line.trim();
      
      // Skip empty lines
      if (!trimmed) continue;
      
      // Check for meta section
      if (trimmed === 'meta {') {
        inMetaSection = true;
        continue;
      }
      
      if (trimmed === '}' && inMetaSection) {
        inMetaSection = false;
        continue;
      }
      
      // Extract name from meta section
      if (inMetaSection && trimmed.startsWith('name:')) {
        name = trimmed.substring(5).trim();
        continue;
      }
      
      // Look for HTTP method and URL (should be the first non-meta line)
      if (!inMetaSection && trimmed.match(/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+/i)) {
        const parts = trimmed.split(/\s+/);
        method = parts[0].toUpperCase();
        
        // Extract URL more carefully - take everything after the method
        const urlPart = trimmed.substring(method.length).trim();
        
        // Take only the URL part (first token after method), stop at any whitespace or line break
        url = urlPart.split(/\s+/)[0];
        
        // Remove any JSON artifacts, brackets, braces, and trailing punctuation
        url = url.replace(/[{}[\],;]$/g, '').replace(/[{}[\]]$/g, '').trim();
        
        // Additional cleanup - remove any remaining single brackets or braces
        while (url.endsWith('{') || url.endsWith('}') || url.endsWith('[') || url.endsWith(']')) {
          url = url.slice(0, -1).trim();
        }
        
        break;
      }
    }
    
    // Final URL cleanup
    if (!url || url.trim() === '') {
      url = 'No URL specified';
    }
    
    return {
      name: name,
      method: method,
      url: url,
      file: fileName,
      folder: folderPath || 'root',
      path: folderPath ? `${folderPath}/${fileName}` : fileName
    };
  } catch (error) {
    console.error('Error parsing .bru file:', error);
    return null;
  }
}

// Enhanced function to find collections with their requests
function findCollections(searchPath) {
  const collections = [];
  
  if (!fs.existsSync(searchPath)) {
    return collections;
  }
  
  try {
    const items = fs.readdirSync(searchPath);
    
    for (const item of items) {
      const itemPath = path.join(searchPath, item);
      const stat = fs.statSync(itemPath);
      
      if (stat.isDirectory()) {
        // Check if it's a Bruno collection (has bruno.json)
        const brunoJsonPath = path.join(itemPath, 'bruno.json');
        if (fs.existsSync(brunoJsonPath)) {
          try {
            const brunoJson = JSON.parse(fs.readFileSync(brunoJsonPath, 'utf8'));
            
            // Find all requests in this collection
            const requests = findRequestsInCollection(itemPath);
            
            collections.push({
              name: brunoJson.name || item,
              path: itemPath,
              version: brunoJson.version || '1.0.0',
              requests: requests,
              requestCount: requests.length
            });
          } catch (error) {
            console.error('Error reading bruno.json:', error);
          }
        }
      }
    }
  } catch (error) {
    console.error('Error reading collections directory:', error);
  }
  
  return collections;
}

// Function to create a temporary collection with only selected requests
async function createTempCollection(originalCollectionPath, selectedRequestPaths) {
  const tempDir = path.join(os.tmpdir(), 'bruno-temp-' + Date.now());
  
  try {
    // Create temp directory
    fs.mkdirSync(tempDir, { recursive: true });
    
    // Copy bruno.json from original collection
    const originalBrunoJson = path.join(originalCollectionPath, 'bruno.json');
    const tempBrunoJson = path.join(tempDir, 'bruno.json');
    
    if (fs.existsSync(originalBrunoJson)) {
      fs.copyFileSync(originalBrunoJson, tempBrunoJson);
    } else {
      // Create a basic bruno.json if it doesn't exist
      const basicBrunoJson = {
        version: '1',
        name: 'Temp Collection',
        type: 'collection'
      };
      fs.writeFileSync(tempBrunoJson, JSON.stringify(basicBrunoJson, null, 2));
    }
    
    // Copy selected .bru files and maintain folder structure
    for (const requestPath of selectedRequestPaths) {
      const originalFilePath = path.join(originalCollectionPath, requestPath);
      const tempFilePath = path.join(tempDir, requestPath);
      
      if (fs.existsSync(originalFilePath)) {
        // Create directory structure if needed
        const tempFileDir = path.dirname(tempFilePath);
        fs.mkdirSync(tempFileDir, { recursive: true });
        
        // Copy the .bru file
        fs.copyFileSync(originalFilePath, tempFilePath);
        console.log(`📋 Copied: ${requestPath}`);
      } else {
        console.warn(`⚠️ File not found: ${originalFilePath}`);
      }
    }
    
    // Copy environments folder if it exists
    const originalEnvPath = path.join(originalCollectionPath, 'environments');
    const tempEnvPath = path.join(tempDir, 'environments');
    
    if (fs.existsSync(originalEnvPath)) {
      copyDirectoryRecursive(originalEnvPath, tempEnvPath);
      console.log('🌍 Copied environments folder');
    }
    
    return tempDir;
  } catch (error) {
    // Clean up on error
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
    throw error;
  }
}

// Helper function to copy directories recursively
function copyDirectoryRecursive(source, target) {
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }
  
  const items = fs.readdirSync(source);
  for (const item of items) {
    const sourcePath = path.join(source, item);
    const targetPath = path.join(target, item);
    
    if (fs.statSync(sourcePath).isDirectory()) {
      copyDirectoryRecursive(sourcePath, targetPath);
    } else {
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
}

// IPC Handlers - Ultra Simple
ipcMain.handle('check-bruno-cli', async () => {
  try {
    await runBrunoCommand(['--version']);
    return { available: true };
  } catch (error) {
    console.error('Bruno CLI not available:', error);
    return { available: false, error: error.message };
  }
});

ipcMain.handle('list-collections', async (event, customPath) => {
  try {
    if (customPath) {
      // Use the custom path provided by user
      console.log('📁 Using custom path:', customPath);
      const collections = findCollections(customPath);
      return { collections };
    }
    
    // Try OneDrive first, then regular Documents (default behavior)
    const oneDrivePath = path.join(os.homedir(), 'OneDrive', 'Documents', 'bruno');
    const regularPath = path.join(os.homedir(), 'Documents', 'bruno');
    
    let collections = findCollections(oneDrivePath);
    if (collections.length === 0) {
      collections = findCollections(regularPath);
    }
    
    console.log('📁 Found collections:', collections);
    return { collections };
  } catch (error) {
    console.error('Error listing collections:', error);
    return { collections: [], error: error.message };
  }
});

// New handler for folder selection
ipcMain.handle('select-collections-folder', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Bruno Collections Folder',
      properties: ['openDirectory'],
      message: 'Choose the folder containing your Bruno collections'
    });
    
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    
    const selectedPath = result.filePaths[0];
    console.log('📂 User selected folder:', selectedPath);
    
    // Immediately scan for collections in the selected folder
    const collections = findCollections(selectedPath);
    
    return { 
      canceled: false, 
      path: selectedPath,
      collections: collections
    };
  } catch (error) {
    console.error('Error selecting folder:', error);
    return { error: error.message };
  }
});

// New handler for data file selection
ipcMain.handle('select-data-file', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Data File (CSV or JSON)',
      properties: ['openFile'],
      filters: [
        { name: 'Data Files', extensions: ['csv', 'json'] },
        { name: 'CSV Files', extensions: ['csv'] },
        { name: 'JSON Files', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      message: 'Choose a CSV or JSON file for data-driven testing'
    });
    
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    
    const selectedPath = result.filePaths[0];
    const fileExtension = path.extname(selectedPath).toLowerCase();
    
    let fileType;
    if (fileExtension === '.csv') {
      fileType = 'csv';
    } else if (fileExtension === '.json') {
      fileType = 'json';
    } else {
      return { error: 'Invalid file type. Please select a CSV or JSON file.' };
    }
    
    console.log('📊 User selected data file:', selectedPath, 'Type:', fileType);
    
    return { 
      canceled: false, 
      path: selectedPath,
      type: fileType
    };
  } catch (error) {
    console.error('Error selecting data file:', error);
    return { error: error.message };
  }
});

ipcMain.handle('run-collection', async (event, { collectionPath, environment, iterations = 1, selectedRequests = [], dataFilePath, dataFileType }) => {
  let tempCollectionPath = null;
  
  try {
    console.log('🚀 Running collection:', collectionPath);
    console.log('📝 Selected requests:', selectedRequests);
    
    let targetPath = collectionPath;
    
    // If specific requests are selected, create a temporary collection
    if (selectedRequests && selectedRequests.length > 0) {
      tempCollectionPath = await createTempCollection(collectionPath, selectedRequests);
      targetPath = tempCollectionPath;
      console.log('📁 Created temporary collection:', tempCollectionPath);
    }
    
    const args = ['run', targetPath];
    
    if (environment) {
      args.push('--env', environment);
    }
    
    if (iterations > 1) {
      args.push('--iteration-count', iterations.toString());
    }
    
    // Add data file parameters if provided
    if (dataFilePath && dataFileType) {
      console.log('📊 Using data file:', dataFilePath, 'Type:', dataFileType);
      if (dataFileType === 'csv') {
        args.push('--csv-file-path', dataFilePath);
      } else if (dataFileType === 'json') {
        args.push('--json-file-path', dataFilePath);
      }
    }
    
    // Generate an HTML report path in temp directory for quick review
    const reportPath = path.join(os.tmpdir(), `bruno-report-${Date.now()}.html`);
    args.push('--reporter-html', reportPath);
    
    let result;
    let success = true;
    let errorMessage = '';
    
    try {
      result = await runBrunoCommand(args);
    } catch (error) {
      console.error('Error running collection:', error);
      success = false;
      errorMessage = error.message;
      // Even if the command failed, we might still have a report
      result = { stdout: '', stderr: error.message };
    }
    
    // Read the generated HTML report so the renderer can display it directly
    // This works even when tests fail, as Bruno still generates the report
    let reportHtml = '';
    try {
      if (fs.existsSync(reportPath)) {
        reportHtml = fs.readFileSync(reportPath, 'utf8');
        console.log('✅ HTML report read successfully');
      } else {
        console.warn('⚠️ Report file not found at expected path:', reportPath);
      }
    } catch (readErr) {
      console.error('Error reading HTML report:', readErr);
    }

    return {
      success: success,
      output: result.stdout,
      error: result.stderr || errorMessage,
      reportPath,
      reportHtml
    };
  } finally {
    // Clean up temporary collection if it was created
    if (tempCollectionPath) {
      try {
        console.log('🧹 Cleaning up temporary collection:', tempCollectionPath);
        fs.rmSync(tempCollectionPath, { recursive: true, force: true });
      } catch (cleanupError) {
        console.error('Error cleaning up temp collection:', cleanupError);
      }
    }
  }
});

console.log('🖥️ Electron main process ready');