#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListPromptsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

// Import all tools
import {
  listFilesTool, handleListFiles,
  readFileTool, handleReadFile,
  writeFileTool, handleWriteFile,
  deleteFileTool, handleDeleteFile,
  copyFileTool, handleCopyFile,
  moveFileTool, handleMoveFile,
  createDirectoryTool, handleCreateDirectory,
  searchFilesTool, handleSearchFiles
} from './tools/file-tools.js';

import {
  executeCommandTool, handleExecuteCommand,
  executeStreamingCommandTool, handleExecuteStreamingCommand,
  killProcessTool, handleKillProcess,
  listProcessesTool, handleListProcesses,
  killAllProcessesTool, handleKillAllProcesses,
  checkCommandTool, handleCheckCommand,
  getSystemInfoTool, handleGetSystemInfo,
  runScriptTool, handleRunScript
} from './tools/command-tools.js';

import {
  replaceLinesTool, handleReplaceLines,
  insertLinesTool, handleInsertLines,
  deleteLinesTool, handleDeleteLines,
  appendToFileTool, handleAppendToFile,
  prependToFileTool, handlePrependToFile,
  findAndReplaceTool, handleFindAndReplace
} from './tools/advanced-file-tools.js';

import {
  analyzeProjectTool, handleAnalyzeProject,
  getProjectStatsTool, handleGetProjectStats,
  findDependenciesTool, handleFindDependencies
} from './tools/project-tools.js';

// Import VS Code integration tools
import {
  searchSymbolsTool, handleSearchSymbols,
  getSymbolDefinitionTool, handleGetSymbolDefinition,
  getDocumentSymbolsTool, handleGetDocumentSymbols,
  getDiagnosticsTool, handleGetDiagnostics
} from './tools/vscode-integration-tools.js';

class VSCodeMCPServer {
  private server: Server;

  constructor() {
    this.server = new Server({
      name: 'custom-vscode-mcp-server',
      version: '2.0.0',
    });

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  private setupToolHandlers() {
    // Register all tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const allTools = [
        // File operation tools
        listFilesTool,
        readFileTool,
        writeFileTool,
        deleteFileTool,
        copyFileTool,
        moveFileTool,
        createDirectoryTool,
        searchFilesTool,
        
        // Advanced file tools
        replaceLinesTool,
        insertLinesTool,
        deleteLinesTool,
        appendToFileTool,
        prependToFileTool,
        findAndReplaceTool,
        
        // Command execution tools
        executeCommandTool,
        executeStreamingCommandTool,
        killProcessTool,
        listProcessesTool,
        killAllProcessesTool,
        checkCommandTool,
        getSystemInfoTool,
        runScriptTool,
        
        // Project analysis tools
        analyzeProjectTool,
        getProjectStatsTool,
        findDependenciesTool,
        
        // VS Code integration tools
        searchSymbolsTool,
        getSymbolDefinitionTool,
        getDocumentSymbolsTool,
        getDiagnosticsTool
      ];

      return { tools: allTools };
    });

    // Handle prompts (required by MCP spec)
    this.server.setRequestHandler(ListPromptsRequestSchema, async () => {
      return {
        prompts: [],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          // File operation handlers
          case 'list_files_code':
            return await handleListFiles(args);
          case 'read_file_code':
            return await handleReadFile(args);
          case 'create_file_code':
            return await handleWriteFile(args);
          case 'delete_file_code':
            return await handleDeleteFile(args);
          case 'copy_file_code':
            return await handleCopyFile(args);
          case 'move_file_code':
            return await handleMoveFile(args);
          case 'create_directory_code':
            return await handleCreateDirectory(args);
          case 'search_files_code':
            return await handleSearchFiles(args);

          // Advanced file operation handlers
          case 'replace_lines_code':
            return await handleReplaceLines(args);
          case 'insert_lines_code':
            return await handleInsertLines(args);
          case 'delete_lines_code':
            return await handleDeleteLines(args);
          case 'append_to_file_code':
            return await handleAppendToFile(args);
          case 'prepend_to_file_code':
            return await handlePrependToFile(args);
          case 'find_and_replace_code':
            return await handleFindAndReplace(args);

          // Command execution handlers
          case 'execute_shell_command_code':
            return await handleExecuteCommand(args);
          case 'execute_streaming_command_code':
            return await handleExecuteStreamingCommand(args);
          case 'kill_process_code':
            return await handleKillProcess(args);
          case 'list_processes_code':
            return await handleListProcesses(args);
          case 'kill_all_processes_code':
            return await handleKillAllProcesses(args);
          case 'check_command_code':
            return await handleCheckCommand(args);
          case 'get_system_info_code':
            return await handleGetSystemInfo(args);
          case 'run_script_code':
            return await handleRunScript(args);

          // Project analysis handlers
          case 'analyze_project_code':
            return await handleAnalyzeProject(args);
          case 'get_project_stats_code':
            return await handleGetProjectStats(args);
          case 'find_dependencies_code':
            return await handleFindDependencies(args);

          // VS Code integration handlers
          case 'search_symbols_code':
            return await handleSearchSymbols(args);
          case 'get_symbol_definition_code':
            return await handleGetSymbolDefinition(args);
          case 'get_document_symbols_code':
            return await handleGetDocumentSymbols(args);
          case 'get_diagnostics_code':
            return await handleGetDiagnostics(args);

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        // Enhanced error reporting
        console.error(`Tool execution error for ${name}:`, errorMessage);
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: true,
                message: errorMessage,
                tool: name,
                timestamp: new Date().toISOString()
              }, null, 2)
            }
          ],
          isError: true,
        };
      }
    });
  }

  private setupErrorHandling() {
    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.error('Received SIGINT, shutting down gracefully...');
      await this.shutdown();
    });

    process.on('SIGTERM', async () => {
      console.error('Received SIGTERM, shutting down gracefully...');
      await this.shutdown();
    });

    // Handle uncaught exceptions with better logging
    process.on('uncaughtException', (error) => {
      console.error('Uncaught Exception:', error);
      console.error('Stack:', error.stack);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
      // Don't exit immediately on unhandled rejection, just log it
    });

    // Handle memory warnings
    process.on('warning', (warning) => {
      if (warning.name === 'MaxListenersExceededWarning') {
        console.warn('Memory warning:', warning.message);
      }
    });
  }

  private async shutdown() {
    try {
      await this.server.close();
      console.error('Server shutdown complete');
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  }

  async run() {
    try {
      // Use STDIO transport for compatibility with Claude and other MCP clients
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      
      // Log server info
      console.error(`Custom VS Code MCP Server v2.0.0 running on stdio`);
      console.error(`Server started successfully with all tools enabled`);
      
    } catch (error) {
      console.error('Failed to start server:', error);
      throw error;
    }
  }
}

// Start the server
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = new VSCodeMCPServer();
  server.run().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

export default VSCodeMCPServer;
