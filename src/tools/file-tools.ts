import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { FileUtils } from '../utils/file-utils.js';

export const listFilesTool: Tool = {
  name: 'list_files_code',
  description: 'List files and directories in a specified path with optional recursive listing',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The directory path to list files from',
        default: '.'
      },
      recursive: {
        type: 'boolean',
        description: 'Whether to list files recursively',
        default: false
      }
    },
    required: ['path']
  }
};

export async function handleListFiles(args: any) {
  const { path = '.', recursive = false } = args;
  
  try {
    const files = await FileUtils.listFiles(path, recursive);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            path,
            recursive,
            files: files.map(f => ({
              name: f.name,
              path: f.path,
              type: f.type,
              size: f.size,
              modified: f.modified?.toISOString()
            })),
            count: files.length
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to list files: ${error}`);
  }
}

export const readFileTool: Tool = {
  name: 'read_file_code',
  description: 'Read the contents of a file with optional encoding and line range',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to read'
      },
      encoding: {
        type: 'string',
        description: 'File encoding (utf8, base64, etc.)',
        default: 'utf8'
      },
      startLine: {
        type: 'number',
        description: 'Start line number (1-based, optional)',
        minimum: 1
      },
      endLine: {
        type: 'number',
        description: 'End line number (1-based, optional)',
        minimum: 1
      },
      maxCharacters: {
        type: 'number',
        description: 'Maximum character count (default: 100,000)',
        default: 100000
      }
    },
    required: ['path']
  }
};

export async function handleReadFile(args: any) {
  const { path, encoding = 'utf8', startLine, endLine, maxCharacters = 100000 } = args;
  
  try {
    // Check file size first
    const size = await FileUtils.getSize(path);
    if (size > maxCharacters) {
      throw new Error(`File size (${size} bytes) exceeds maximum allowed size (${maxCharacters} bytes)`);
    }

    let content = await FileUtils.readFile(path, encoding);
    
    // Apply line range if specified
    if (startLine !== undefined || endLine !== undefined) {
      const lines = content.split('\n');
      const start = (startLine || 1) - 1;
      const end = endLine ? endLine : lines.length;
      content = lines.slice(start, end).join('\n');
    }
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            path,
            encoding,
            size,
            content,
            lineRange: startLine || endLine ? { startLine: startLine || 1, endLine: endLine || 'end' } : undefined
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to read file ${path}: ${error}`);
  }
}

export const writeFileTool: Tool = {
  name: 'create_file_code',
  description: 'Create a new file or overwrite an existing file with content',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to create'
      },
      content: {
        type: 'string',
        description: 'The content to write to the file'
      },
      overwrite: {
        type: 'boolean',
        description: 'Whether to overwrite if the file exists',
        default: false
      },
      ignoreIfExists: {
        type: 'boolean',
        description: 'Whether to ignore if the file exists',
        default: false
      }
    },
    required: ['path', 'content']
  }
};

export async function handleWriteFile(args: any) {
  const { path, content, overwrite = false, ignoreIfExists = false } = args;
  
  try {
    // Check if file exists and handle accordingly
    const exists = await FileUtils.exists(path);
    if (exists && !overwrite && !ignoreIfExists) {
      throw new Error(`File ${path} already exists. Use overwrite=true to replace it.`);
    }
    
    if (exists && ignoreIfExists) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              success: true,
              path,
              message: `File ${path} already exists, ignoring creation`,
              skipped: true
            }, null, 2)
          }
        ]
      };
    }

    await FileUtils.writeFile(path, content);
    const fileInfo = await FileUtils.getFileInfo(path);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            size: fileInfo?.size,
            message: `File ${path} created successfully`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to write file ${path}: ${error}`);
  }
}

export const deleteFileTool: Tool = {
  name: 'delete_file_code',
  description: 'Delete a file or directory',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file or directory to delete'
      },
      recursive: {
        type: 'boolean',
        description: 'Whether to delete directories recursively',
        default: false
      }
    },
    required: ['path']
  }
};

export async function handleDeleteFile(args: any) {
  const { path, recursive = false } = args;
  
  try {
    const fileInfo = await FileUtils.getFileInfo(path);
    if (!fileInfo) {
      throw new Error(`File or directory ${path} does not exist`);
    }
    
    if (fileInfo.type === 'directory' && !recursive) {
      throw new Error(`Cannot delete directory ${path} without recursive option`);
    }
    
    await FileUtils.delete(path);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            type: fileInfo.type,
            message: `${fileInfo.type} ${path} deleted successfully`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to delete ${path}: ${error}`);
  }
}

export const copyFileTool: Tool = {
  name: 'copy_file_code',
  description: 'Copy a file or directory to another location',
  inputSchema: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        description: 'The source path to copy from'
      },
      destination: {
        type: 'string',
        description: 'The destination path to copy to'
      },
      overwrite: {
        type: 'boolean',
        description: 'Whether to overwrite existing files',
        default: false
      }
    },
    required: ['source', 'destination']
  }
};

export async function handleCopyFile(args: any) {
  const { source, destination, overwrite = false } = args;
  
  try {
    const sourceInfo = await FileUtils.getFileInfo(source);
    if (!sourceInfo) {
      throw new Error(`Source ${source} does not exist`);
    }
    
    if (!overwrite && await FileUtils.exists(destination)) {
      throw new Error(`Destination ${destination} already exists. Use overwrite option to replace it.`);
    }
    
    await FileUtils.copy(source, destination);
    const destInfo = await FileUtils.getFileInfo(destination);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            source,
            destination,
            type: sourceInfo.type,
            size: destInfo?.size,
            message: `${sourceInfo.type} copied from ${source} to ${destination}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to copy ${source} to ${destination}: ${error}`);
  }
}

export const moveFileTool: Tool = {
  name: 'move_file_code',
  description: 'Move or rename a file or directory',
  inputSchema: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        description: 'The source path to move from'
      },
      destination: {
        type: 'string',
        description: 'The destination path to move to'
      }
    },
    required: ['source', 'destination']
  }
};

export async function handleMoveFile(args: any) {
  const { source, destination } = args;
  
  try {
    const sourceInfo = await FileUtils.getFileInfo(source);
    if (!sourceInfo) {
      throw new Error(`Source ${source} does not exist`);
    }
    
    await FileUtils.move(source, destination);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            source,
            destination,
            type: sourceInfo.type,
            message: `${sourceInfo.type} moved from ${source} to ${destination}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to move ${source} to ${destination}: ${error}`);
  }
}

export const createDirectoryTool: Tool = {
  name: 'create_directory_code',
  description: 'Create a new directory',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path of the directory to create'
      },
      recursive: {
        type: 'boolean',
        description: 'Whether to create parent directories if they dont exist',
        default: true
      }
    },
    required: ['path']
  }
};

export async function handleCreateDirectory(args: any) {
  const { path, recursive = true } = args;
  
  try {
    if (await FileUtils.exists(path)) {
      throw new Error(`Directory ${path} already exists`);
    }
    
    await FileUtils.createDirectory(path);
    const dirInfo = await FileUtils.getFileInfo(path);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            created: dirInfo?.modified?.toISOString(),
            message: `Directory ${path} created successfully`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to create directory ${path}: ${error}`);
  }
}

export const searchFilesTool: Tool = {
  name: 'search_files_code',
  description: 'Search for text patterns in files within a directory',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: {
        type: 'string',
        description: 'The text pattern to search for (regex supported)'
      },
      directory: {
        type: 'string',
        description: 'The directory to search in',
        default: '.'
      },
      filePattern: {
        type: 'string',
        description: 'File pattern to match (glob pattern)',
        default: '**/*'
      },
      caseSensitive: {
        type: 'boolean',
        description: 'Whether the search should be case sensitive',
        default: false
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results to return',
        default: 100
      }
    },
    required: ['pattern']
  }
};

export async function handleSearchFiles(args: any) {
  const { pattern, directory = '.', filePattern = '**/*', caseSensitive = false, maxResults = 100 } = args;
  
  try {
    const results = await FileUtils.searchInFiles(pattern, directory, filePattern, caseSensitive, maxResults);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            pattern,
            directory,
            filePattern,
            caseSensitive,
            results: results,
            totalResults: results.length
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to search files: ${error}`);
  }
}
