import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CommandUtils } from '../utils/command-utils.js';

export const executeCommandTool: Tool = {
  name: 'execute_shell_command_code',
  description: 'Execute shell commands in VS Code integrated terminal',
  inputSchema: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'The shell command to execute'
      },
      cwd: {
        type: 'string',
        description: 'Optional working directory for the command',
        default: '.'
      },
      timeout: {
        type: 'number',
        description: 'Command timeout in milliseconds (default: 10000)',
        default: 10000
      }
    },
    required: ['command']
  }
};

export async function handleExecuteCommand(args: any) {
  const { command, cwd = '.', timeout = 10000 } = args;
  
  try {
    const result = await CommandUtils.executeCommand(command, cwd, timeout);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            command,
            cwd,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: result.stderr,
            duration: result.duration,
            success: result.exitCode === 0
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to execute command: ${error}`);
  }
}

export const executeStreamingCommandTool: Tool = {
  name: 'execute_streaming_command_code',
  description: 'Execute shell commands with streaming output',
  inputSchema: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'The shell command to execute'
      },
      cwd: {
        type: 'string',
        description: 'Optional working directory for the command',
        default: '.'
      },
      timeout: {
        type: 'number',
        description: 'Command timeout in milliseconds',
        default: 30000
      }
    },
    required: ['command']
  }
};

export async function handleExecuteStreamingCommand(args: any) {
  const { command, cwd = '.', timeout = 30000 } = args;
  
  try {
    const result = await CommandUtils.executeStreamingCommand(command, cwd, timeout);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            command,
            cwd,
            exitCode: result.exitCode,
            output: result.output,
            duration: result.duration,
            success: result.exitCode === 0
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to execute streaming command: ${error}`);
  }
}

export const killProcessTool: Tool = {
  name: 'kill_process_code',
  description: 'Kill a process by PID or name',
  inputSchema: {
    type: 'object',
    properties: {
      pid: {
        type: 'number',
        description: 'Process ID to kill'
      },
      name: {
        type: 'string',
        description: 'Process name to kill (alternative to PID)'
      },
      signal: {
        type: 'string',
        description: 'Signal to send (default: SIGTERM)',
        default: 'SIGTERM'
      }
    }
  }
};

export async function handleKillProcess(args: any) {
  const { pid, name, signal = 'SIGTERM' } = args;
  
  try {
    if (!pid && !name) {
      throw new Error('Either pid or name must be provided');
    }
    
    const result = await CommandUtils.killProcess(pid, name, signal);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            pid: pid || result.pid,
            name: name || result.name,
            signal,
            success: result.success,
            message: result.message
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to kill process: ${error}`);
  }
}

export const listProcessesTool: Tool = {
  name: 'list_processes_code',
  description: 'List running processes with filtering options',
  inputSchema: {
    type: 'object',
    properties: {
      filter: {
        type: 'string',
        description: 'Filter processes by name or command'
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results to return',
        default: 50
      }
    }
  }
};

export async function handleListProcesses(args: any) {
  const { filter, maxResults = 50 } = args;
  
  try {
    const processes = await CommandUtils.listProcesses(filter, maxResults);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            filter,
            count: processes.length,
            processes: processes.map(p => ({
              pid: p.pid,
              name: p.name,
              command: p.command,
              cpu: p.cpu,
              memory: p.memory
            }))
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to list processes: ${error}`);
  }
}

export const killAllProcessesTool: Tool = {
  name: 'kill_all_processes_code',
  description: 'Kill all processes matching a pattern (use with caution)',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: {
        type: 'string',
        description: 'Pattern to match process names or commands'
      },
      signal: {
        type: 'string',
        description: 'Signal to send (default: SIGTERM)',
        default: 'SIGTERM'
      },
      excludeOwn: {
        type: 'boolean',
        description: 'Whether to exclude the current process',
        default: true
      }
    },
    required: ['pattern']
  }
};

export async function handleKillAllProcesses(args: any) {
  const { pattern, signal = 'SIGTERM', excludeOwn = true } = args;
  
  try {
    const result = await CommandUtils.killAllProcesses(pattern, signal, excludeOwn);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            pattern,
            signal,
            killed: result.killed,
            failed: result.failed,
            total: result.killed.length + result.failed.length,
            message: `Killed ${result.killed.length} processes, ${result.failed.length} failed`
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to kill processes: ${error}`);
  }
}

export const checkCommandTool: Tool = {
  name: 'check_command_code',
  description: 'Check if a command is available on the system',
  inputSchema: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'The command to check'
      }
    },
    required: ['command']
  }
};

export async function handleCheckCommand(args: any) {
  const { command } = args;
  
  try {
    const result = await CommandUtils.checkCommand(command);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            command,
            available: result.available,
            path: result.path,
            version: result.version
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to check command: ${error}`);
  }
}

export const getSystemInfoTool: Tool = {
  name: 'get_system_info_code',
  description: 'Get system information including OS, CPU, memory, and disk usage',
  inputSchema: {
    type: 'object',
    properties: {}
  }
};

export async function handleGetSystemInfo(args: any) {
  try {
    const info = await CommandUtils.getSystemInfo();
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(info, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to get system info: ${error}`);
  }
}

export const runScriptTool: Tool = {
  name: 'run_script_code',
  description: 'Run a script file with the appropriate interpreter',
  inputSchema: {
    type: 'object',
    properties: {
      scriptPath: {
        type: 'string',
        description: 'Path to the script file'
      },
      args: {
        type: 'array',
        items: { type: 'string' },
        description: 'Arguments to pass to the script',
        default: []
      },
      cwd: {
        type: 'string',
        description: 'Working directory for script execution',
        default: '.'
      },
      timeout: {
        type: 'number',
        description: 'Script timeout in milliseconds',
        default: 30000
      }
    },
    required: ['scriptPath']
  }
};

export async function handleRunScript(args: any) {
  const { scriptPath, args: scriptArgs = [], cwd = '.', timeout = 30000 } = args;
  
  try {
    const result = await CommandUtils.runScript(scriptPath, scriptArgs, cwd, timeout);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            scriptPath,
            args: scriptArgs,
            cwd,
            exitCode: result.exitCode,
            stdout: result.stdout,
            stderr: result.stderr,
            duration: result.duration,
            success: result.exitCode === 0
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to run script: ${error}`);
  }
}
