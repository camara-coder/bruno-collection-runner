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

// Simple function to find collections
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
            collections.push({
              name: brunoJson.name || item,
              path: itemPath,
              version: brunoJson.version || '1.0.0'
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

ipcMain.handle('run-collection', async (event, { collectionPath, environment, iterations = 1 }) => {
  try {
    console.log('🚀 Running collection:', collectionPath);
    
    const args = ['run', collectionPath];
    
    if (environment) {
      args.push('--env', environment);
    }
    
    if (iterations > 1) {
      args.push('--iterations', iterations.toString());
    }
    
    const result = await runBrunoCommand(args);
    
    return {
      success: true,
      output: result.stdout,
      error: result.stderr
    };
  } catch (error) {
    console.error('Error running collection:', error);
    return {
      success: false,
      error: error.message
    };
  }
});

console.log('🖥️ Electron main process ready');