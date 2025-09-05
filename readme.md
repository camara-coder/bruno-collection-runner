# Bruno Collection Runner

A modern web-based collection runner for Bruno API client that provides a user-friendly interface for executing API collections with advanced features like data-driven testing, environment management, and real-time execution monitoring.

## Features

### 🚀 Core Features
- **Collection Management**: Browse and select Bruno collections from your filesystem
- **Request Selection**: Choose specific requests or folders to execute
- **Environment Support**: Use Bruno environments and custom environment variables
- **Data-Driven Testing**: Upload CSV/JSON files for parameterized testing
- **Multiple Iterations**: Run collections multiple times with configurable delays
- **Tag Filtering**: Include or exclude requests based on tags
- **Real-time Monitoring**: Live execution updates via WebSocket connection
- **Execution History**: Track and review past executions
- **Report Generation**: Download detailed execution reports

### 🎯 Advanced Features
- **Responsive UI**: Modern, mobile-friendly interface built with React and Tailwind CSS
- **WebSocket Integration**: Real-time execution updates without polling
- **File Management**: Upload, manage, and delete data files
- **Error Handling**: Comprehensive error reporting and recovery
- **Health Monitoring**: Bruno CLI availability and system status checks
- **Docker Support**: Complete containerization for easy deployment

## Prerequisites

- **Bruno CLI**: Install the Bruno CLI tool
  ```bash
  npm install -g @usebruno/cli
  ```
- **Python 3.11+**: For the backend API
- **Node.js 18+**: For the frontend (if running development mode)
- **Bruno Collections**: Existing Bruno collections on your filesystem

## Quick Start

### Option 1: Docker (Recommended)

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd bruno-collection-runner
   ```

2. **Start with Docker Compose**
   ```bash
   docker-compose up -d
   ```

3. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs

### Option 2: Development Setup

#### Backend Setup

1. **Navigate to backend directory**
   ```bash
   cd backend
   ```

2. **Create virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Run the backend**
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

#### Frontend Setup

1. **Navigate to frontend directory**
   ```bash
   cd frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

4. **Access the application**
   - Frontend: http://localhost:5173
   - Backend will proxy to http://localhost:8000

## Project Structure

```
bruno-collection-runner/
├── backend/                   # Python FastAPI backend
│   ├── app/
│   │   ├── api/              # API endpoints
│   │   │   ├── collections.py # Collection management
│   │   │   └── runner.py     # Execution engine
│   │   ├── core/             # Core functionality
│   │   │   ├── config.py     # Configuration
│   │   │   └── bruno_cli.py  # Bruno CLI interface
│   │   ├── models/           # Data models
│   │   └── utils/            # Utility functions
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                 # React TypeScript frontend
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── hooks/           # Custom React hooks
│   │   ├── services/        # API services
│   │   ├── types/           # TypeScript types
│   │   └── utils/           # Utility functions
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

## Usage Guide

### 1. Collection Selection
- Browse collections from your filesystem
- Use the search functionality to find specific collections
- View collection metadata (requests, folders, environments)
- Use custom path option to specify collection directories

### 2. Request Configuration
- Select specific requests to run or run all requests
- Filter by folders or tags
- View request details (method, URL, headers)
- Search and filter requests

### 3. Execution Settings
- **Iterations**: Set how many times to run the collection (1-100)
- **Delay**: Add delay between iterations in milliseconds
- **Environment**: Choose from available Bruno environments
- **Environment Variables**: Add custom variables or override existing ones
- **Tags**: Include/exclude requests based on tags
- **Data Files**: Upload CSV or JSON files for data-driven testing

### 4. Data-Driven Testing
- **CSV Support**: Upload CSV files with headers as variable names
- **JSON Support**: Upload JSON files (arrays of objects or single objects)
- **File Management**: View, select, and delete uploaded data files
- **Auto-mapping**: Variables from data files are automatically available in requests

### 5. Execution Monitoring
- **Real-time Updates**: Live progress tracking via WebSocket
- **Detailed Results**: View individual request results
- **Iteration Breakdown**: See results for each iteration
- **Error Details**: Comprehensive error reporting
- **Status Indicators**: Visual status for each request and iteration

### 6. Results and Reporting
- **Execution History**: View past executions
- **Detailed Reports**: Download JSON reports with full execution data
- **Success Rates**: Visual statistics and success percentages
- **Response Times**: Monitor API performance
- **Assertion Results**: Track test assertion results

## API Endpoints

### Collections
- `GET /api/collections` - List all collections
- `GET /api/collections/{path}` - Get collection details
- `GET /api/collections/{path}/requests` - Get collection requests
- `GET /api/collections/{path}/environments` - Get collection environments
- `POST /api/collections/upload-data-file` - Upload data file
- `GET /api/collections/data-files` - List uploaded files

### Execution
- `POST /api/runner/execute` - Start collection execution
- `GET /api/runner/executions/{id}` - Get execution status
- `GET /api/runner/executions` - List all executions
- `POST /api/runner/executions/{id}/cancel` - Cancel execution
- `DELETE /api/runner/executions/{id}` - Delete execution
- `GET /api/runner/health` - Check runner health

### WebSocket
- `WS /ws/{execution_id}` - Real-time execution updates

## Configuration

### Environment Variables

#### Backend
- `DEBUG`: Enable debug mode (default: False)
- `BRUNO_CLI_COMMAND`: Bruno CLI command (default: "bru")
- `MAX_EXECUTION_TIME`: Maximum execution time in seconds (default: 300)
- `UPLOAD_DIR`: Directory for uploaded files (default: "uploads")
- `MAX_FILE_SIZE`: Maximum file size in bytes (default: 10MB)
- `DEFAULT_COLLECTIONS_DIR`: Default collections directory

#### Frontend
- `VITE_API_URL`: Backend API URL (default: http://localhost:8000)
- `VITE_WS_URL`: WebSocket URL (default: ws://localhost:8000)

### Docker Configuration
The `docker-compose.yml` file includes:
- Backend service with Bruno CLI pre-installed
- Frontend service with Nginx
- Volume mounts for collections and uploads
- Health checks and restart policies

## Troubleshooting

### Common Issues

1. **Bruno CLI not found**
   - Install Bruno CLI: `npm install -g @usebruno/cli`
   - Verify installation: `bru --version`
   - Check PATH environment variable

2. **Collections not loading**
   - Verify collections directory exists
   - Check file permissions
   - Ensure collections contain .bru files

3. **WebSocket connection issues**
   - Check firewall settings
   - Verify WebSocket URL configuration
   - Ensure backend is running and accessible

4. **File upload errors**
   - Check file size limits (max 10MB)
   - Verify file format (CSV/JSON only)
   - Ensure upload directory permissions

### Logging
- Backend logs are available in the console when running in development mode
- Use `DEBUG=true` environment variable for verbose logging
- Check browser developer tools for frontend issues

## Development

### Backend Development
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Frontend Development
```bash
cd frontend
npm install
npm run dev
```

### Building for Production
```bash
# Backend
cd backend
pip install -r requirements.txt

# Frontend
cd frontend
npm install
npm run build
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- [Bruno](https://usebruno.com/) - The amazing offline-first API client
- [FastAPI](https://fastapi.tiangolo.com/) - Modern Python web framework
- [React](https://reactjs.org/) - Frontend library
- [Tailwind CSS](https://tailwindcss.com/) - Utility-first CSS framework

## Support

If you encounter any issues or have questions:

1. Check the troubleshooting section
2. Review the API documentation at `/docs`
3. Check the browser console for error messages
4. Verify Bruno CLI installation and collection format
5. Open an issue with detailed error information

---

**Note**: This application requires Bruno CLI to be installed and accessible in the system PATH. Make sure your Bruno collections are properly formatted and accessible to the application.