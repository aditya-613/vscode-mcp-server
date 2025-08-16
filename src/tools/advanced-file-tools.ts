import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { FileUtils } from '../utils/file-utils.js';

export const replaceLinesTool: Tool = {
  name: 'replace_lines_code',
  description: 'Replace specific lines in existing files with exact content validation',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      startLine: {
        type: 'number',
        description: 'The start line number (1-based, inclusive)'
      },
      endLine: {
        type: 'number',
        description: 'The end line number (1-based, inclusive)'
      },
      content: {
        type: 'string',
        description: 'The new content to replace the lines with'
      },
      originalCode: {
        type: 'string',
        description: 'The original code for validation - must match exactly'
      }
    },
    required: ['path', 'startLine', 'endLine', 'content', 'originalCode']
  }
};

export async function handleReplaceLines(args: any) {
  const { path, startLine, endLine, content, originalCode } = args;
  
  try {
    // Read current file content
    const fileContent = await FileUtils.readFile(path);
    const lines = fileContent.split('\n');
    
    // Validate line numbers
    if (startLine < 1 || endLine < 1 || startLine > lines.length || endLine > lines.length) {
      throw new Error(`Invalid line numbers. File has ${lines.length} lines.`);
    }
    
    if (startLine > endLine) {
      throw new Error('Start line cannot be greater than end line');
    }
    
    // Extract the lines to be replaced for validation
    const existingLines = lines.slice(startLine - 1, endLine);
    const existingContent = existingLines.join('\n');
    
    // Validate original code matches
    if (existingContent !== originalCode) {
      throw new Error(`Original code validation failed. Expected content does not match current file content at lines ${startLine}-${endLine}`);
    }
    
    // Replace the lines
    const newLines = [...lines.slice(0, startLine - 1), content, ...lines.slice(endLine)];
    const newContent = newLines.join('\n');
    
    // Write the modified content back
    await FileUtils.writeFile(path, newContent);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            startLine,
            endLine,
            linesReplaced: endLine - startLine + 1,
            message: `Successfully replaced lines ${startLine}-${endLine} in ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to replace lines: ${error}`);
  }
}

export const insertLinesTool: Tool = {
  name: 'insert_lines_code',
  description: 'Insert new lines at a specific position in a file',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      line: {
        type: 'number',
        description: 'The line number where to insert (1-based)'
      },
      content: {
        type: 'string',
        description: 'The content to insert'
      }
    },
    required: ['path', 'line', 'content']
  }
};

export async function handleInsertLines(args: any) {
  const { path, line, content } = args;
  
  try {
    const fileContent = await FileUtils.readFile(path);
    const lines = fileContent.split('\n');
    
    // Validate line number
    if (line < 1 || line > lines.length + 1) {
      throw new Error(`Invalid line number. File has ${lines.length} lines.`);
    }
    
    // Insert the content
    lines.splice(line - 1, 0, content);
    const newContent = lines.join('\n');
    
    await FileUtils.writeFile(path, newContent);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            insertedAt: line,
            message: `Successfully inserted content at line ${line} in ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to insert lines: ${error}`);
  }
}

export const deleteLinesTool: Tool = {
  name: 'delete_lines_code',
  description: 'Delete specific lines from a file',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      startLine: {
        type: 'number',
        description: 'The start line number (1-based, inclusive)'
      },
      endLine: {
        type: 'number',
        description: 'The end line number (1-based, inclusive)'
      }
    },
    required: ['path', 'startLine', 'endLine']
  }
};

export async function handleDeleteLines(args: any) {
  const { path, startLine, endLine } = args;
  
  try {
    const fileContent = await FileUtils.readFile(path);
    const lines = fileContent.split('\n');
    
    // Validate line numbers
    if (startLine < 1 || endLine < 1 || startLine > lines.length || endLine > lines.length) {
      throw new Error(`Invalid line numbers. File has ${lines.length} lines.`);
    }
    
    if (startLine > endLine) {
      throw new Error('Start line cannot be greater than end line');
    }
    
    // Delete the lines
    lines.splice(startLine - 1, endLine - startLine + 1);
    const newContent = lines.join('\n');
    
    await FileUtils.writeFile(path, newContent);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            startLine,
            endLine,
            linesDeleted: endLine - startLine + 1,
            message: `Successfully deleted lines ${startLine}-${endLine} from ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to delete lines: ${error}`);
  }
}

export const appendToFileTool: Tool = {
  name: 'append_to_file_code',
  description: 'Append content to the end of a file',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      content: {
        type: 'string',
        description: 'The content to append'
      }
    },
    required: ['path', 'content']
  }
};

export async function handleAppendToFile(args: any) {
  const { path, content } = args;
  
  try {
    const fileContent = await FileUtils.readFile(path);
    const newContent = fileContent + '\n' + content;
    
    await FileUtils.writeFile(path, newContent);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            message: `Successfully appended content to ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to append to file: ${error}`);
  }
}

export const prependToFileTool: Tool = {
  name: 'prepend_to_file_code',
  description: 'Prepend content to the beginning of a file',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      content: {
        type: 'string',
        description: 'The content to prepend'
      }
    },
    required: ['path', 'content']
  }
};

export async function handlePrependToFile(args: any) {
  const { path, content } = args;
  
  try {
    const fileContent = await FileUtils.readFile(path);
    const newContent = content + '\n' + fileContent;
    
    await FileUtils.writeFile(path, newContent);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            message: `Successfully prepended content to ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to prepend to file: ${error}`);
  }
}

export const findAndReplaceTool: Tool = {
  name: 'find_and_replace_code',
  description: 'Find and replace text patterns in a file with regex support',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to modify'
      },
      searchPattern: {
        type: 'string',
        description: 'The pattern to search for (supports regex)'
      },
      replaceWith: {
        type: 'string',
        description: 'The replacement text'
      },
      isRegex: {
        type: 'boolean',
        description: 'Whether the search pattern is a regex',
        default: false
      },
      caseSensitive: {
        type: 'boolean',
        description: 'Whether the search should be case sensitive',
        default: true
      },
      replaceAll: {
        type: 'boolean',
        description: 'Whether to replace all occurrences',
        default: true
      }
    },
    required: ['path', 'searchPattern', 'replaceWith']
  }
};

export async function handleFindAndReplace(args: any) {
  const { path, searchPattern, replaceWith, isRegex = false, caseSensitive = true, replaceAll = true } = args;
  
  try {
    const fileContent = await FileUtils.readFile(path);
    let newContent: string;
    let replacements = 0;
    
    if (isRegex) {
      const flags = caseSensitive ? (replaceAll ? 'g' : '') : (replaceAll ? 'gi' : 'i');
      const regex = new RegExp(searchPattern, flags);
      const matches = fileContent.match(regex);
      replacements = matches ? matches.length : 0;
      newContent = fileContent.replace(regex, replaceWith);
    } else {
      if (replaceAll) {
        const searchRegex = new RegExp(
          searchPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 
          caseSensitive ? 'g' : 'gi'
        );
        const matches = fileContent.match(searchRegex);
        replacements = matches ? matches.length : 0;
        newContent = fileContent.replace(searchRegex, replaceWith);
      } else {
        const index = caseSensitive ? 
          fileContent.indexOf(searchPattern) : 
          fileContent.toLowerCase().indexOf(searchPattern.toLowerCase());
        
        if (index !== -1) {
          newContent = fileContent.substring(0, index) + 
                      replaceWith + 
                      fileContent.substring(index + searchPattern.length);
          replacements = 1;
        } else {
          newContent = fileContent;
          replacements = 0;
        }
      }
    }
    
    if (replacements > 0) {
      await FileUtils.writeFile(path, newContent);
    }
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            path,
            searchPattern,
            replaceWith,
            replacements,
            message: `Successfully made ${replacements} replacement(s) in ${path}`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to find and replace: ${error}`);
  }
}
