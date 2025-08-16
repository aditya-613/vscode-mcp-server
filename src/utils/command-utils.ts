import { spawn, ChildProcess, exec } from 'child_process';
import { promisify } from 'util';
import * as os from 'os';
import kill from 'tree-kill';

const execAsync = promisify(exec);

interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  command: string;
  cwd: string;
  duration: number;
}

interface StreamingCommandResult {
  output: string;
  exitCode: number;
  duration: number;
}

interface ProcessInfo {
  pid: number;
  name: string;
  command: string;
  cpu?: string;
  memory?: string;
}

interface KillResult {
  success: boolean;
  message: string;
  pid?: number;
  name?: string;
}

interface KillAllResult {
  killed: ProcessInfo[];
  failed: ProcessInfo[];
}

interface CommandAvailability {
  available: boolean;
  path?: string;
  version?: string;
}

export class CommandUtils {
  private static runningProcesses = new Map<string, ChildProcess>();

  /**
   * Execute a shell command
   */
  static async executeCommand(
    command: string,
    cwd: string = '.',
    timeout: number = 10000
  ): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const processId = `${Date.now()}_${Math.random()}`;
      const resolvedCwd = cwd === '.' ? process.cwd() : cwd;
      
      const child = spawn(command, [], {
        cwd: resolvedCwd,
        shell: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      this.runningProcesses.set(processId, child);

      let stdout = '';
      let stderr = '';

      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      const timeoutId = setTimeout(() => {
        this.killProcessById(processId);
        reject(new Error(`Command timed out after ${timeout}ms: ${command}`));
      }, timeout);

      child.on('close', (code) => {
        clearTimeout(timeoutId);
        this.runningProcesses.delete(processId);
        
        const duration = Date.now() - startTime;
        
        resolve({
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code || 0,
          command,
          cwd: resolvedCwd,
          duration
        });
      });

      child.on('error', (error) => {
        clearTimeout(timeoutId);
        this.runningProcesses.delete(processId);
        reject(new Error(`Failed to execute command: ${error.message}`));
      });
    });
  }

  /**
   * Execute command with streaming output
   */
  static async executeStreamingCommand(
    command: string,
    cwd: string = '.',
    timeout: number = 30000
  ): Promise<StreamingCommandResult> {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const processId = `${Date.now()}_${Math.random()}`;
      const resolvedCwd = cwd === '.' ? process.cwd() : cwd;
      
      const child = spawn(command, [], {
        cwd: resolvedCwd,
        shell: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      this.runningProcesses.set(processId, child);

      let output = '';

      child.stdout?.on('data', (data) => {
        const text = data.toString();
        output += text;
      });

      child.stderr?.on('data', (data) => {
        const text = data.toString();
        output += text;
      });

      const timeoutId = setTimeout(() => {
        this.killProcessById(processId);
        reject(new Error(`Command timed out after ${timeout}ms: ${command}`));
      }, timeout);

      child.on('close', (code) => {
        clearTimeout(timeoutId);
        this.runningProcesses.delete(processId);
        
        const duration = Date.now() - startTime;
        
        resolve({
          output: output.trim(),
          exitCode: code || 0,
          duration
        });
      });

      child.on('error', (error) => {
        clearTimeout(timeoutId);
        this.runningProcesses.delete(processId);
        reject(new Error(`Failed to execute command: ${error.message}`));
      });
    });
  }

  /**
   * Kill a process by PID or name
   */
  static async killProcess(pid?: number, name?: string, signal: string = 'SIGTERM'): Promise<KillResult> {
    try {
      if (pid) {
        return new Promise((resolve) => {
          kill(pid, signal, (err) => {
            if (err) {
              resolve({
                success: false,
                message: `Failed to kill process ${pid}: ${err.message}`,
                pid
              });
            } else {
              resolve({
                success: true,
                message: `Process ${pid} killed successfully`,
                pid
              });
            }
          });
        });
      } else if (name) {
        // Find process by name and kill it
        const processes = await this.listProcesses(name, 10);
        if (processes.length === 0) {
          return {
            success: false,
            message: `No processes found with name: ${name}`,
            name
          };
        }

        const targetProcess = processes[0];
        return this.killProcess(targetProcess.pid, undefined, signal);
      } else {
        return {
          success: false,
          message: 'Either pid or name must be provided'
        };
      }
    } catch (error) {
      return {
        success: false,
        message: `Error killing process: ${error}`
      };
    }
  }

  /**
   * List running processes
   */
  static async listProcesses(filter?: string, maxResults: number = 50): Promise<ProcessInfo[]> {
    try {
      let command: string;
      
      if (process.platform === 'win32') {
        command = 'tasklist /fo csv';
      } else {
        command = 'ps aux';
      }

      const result = await this.executeCommand(command);
      const processes: ProcessInfo[] = [];

      if (process.platform === 'win32') {
        // Parse Windows tasklist output
        const lines = result.stdout.split('\n').slice(1); // Skip header
        for (const line of lines) {
          if (line.trim()) {
            const parts = line.split(',').map(p => p.replace(/"/g, ''));
            if (parts.length >= 2) {
              const processInfo: ProcessInfo = {
                pid: parseInt(parts[1]) || 0,
                name: parts[0] || '',
                command: parts[0] || '',
                memory: parts[4] || ''
              };
              
              if (!filter || processInfo.name.toLowerCase().includes(filter.toLowerCase()) || 
                  processInfo.command.toLowerCase().includes(filter.toLowerCase())) {
                processes.push(processInfo);
              }
            }
          }
        }
      } else {
        // Parse Unix ps output
        const lines = result.stdout.split('\n').slice(1); // Skip header
        for (const line of lines) {
          if (line.trim()) {
            const parts = line.trim().split(/\s+/);
            if (parts.length >= 11) {
              const processInfo: ProcessInfo = {
                pid: parseInt(parts[1]) || 0,
                name: parts[10] || '',
                command: parts.slice(10).join(' '),
                cpu: parts[2] || '',
                memory: parts[3] || ''
              };
              
              if (!filter || processInfo.name.toLowerCase().includes(filter.toLowerCase()) || 
                  processInfo.command.toLowerCase().includes(filter.toLowerCase())) {
                processes.push(processInfo);
              }
            }
          }
        }
      }

      return processes.slice(0, maxResults);
    } catch (error) {
      throw new Error(`Failed to list processes: ${error}`);
    }
  }

  /**
   * Kill all processes matching a pattern
   */
  static async killAllProcesses(
    pattern: string,
    signal: string = 'SIGTERM',
    excludeOwn: boolean = true
  ): Promise<KillAllResult> {
    try {
      const processes = await this.listProcesses(pattern, 100);
      const currentPid = process.pid;
      
      const targetProcesses = excludeOwn ? 
        processes.filter(p => p.pid !== currentPid) : 
        processes;

      const killed: ProcessInfo[] = [];
      const failed: ProcessInfo[] = [];

      for (const proc of targetProcesses) {
        const result = await this.killProcess(proc.pid, undefined, signal);
        if (result.success) {
          killed.push(proc);
        } else {
          failed.push(proc);
        }
      }

      return { killed, failed };
    } catch (error) {
      throw new Error(`Failed to kill processes: ${error}`);
    }
  }

  /**
   * Check if a command is available
   */
  static async checkCommand(command: string): Promise<CommandAvailability> {
    try {
      // Try to get the path
      let pathResult: CommandResult;
      try {
        pathResult = await this.executeCommand(
          process.platform === 'win32' ? `where ${command}` : `which ${command}`,
          '.',
          5000
        );
      } catch {
        return { available: false };
      }

      if (pathResult.exitCode !== 0) {
        return { available: false };
      }

      // Try to get version
      let version: string | undefined;
      try {
        const versionResult = await this.executeCommand(`${command} --version`, '.', 5000);
        if (versionResult.exitCode === 0) {
          version = versionResult.stdout.split('\n')[0];
        }
      } catch {
        // Version command failed, but command exists
      }

      return {
        available: true,
        path: pathResult.stdout.trim(),
        version
      };
    } catch (error) {
      return { available: false };
    }
  }

  /**
   * Get system information
   */
  static async getSystemInfo(): Promise<Record<string, any>> {
    try {
      const [nodeVersion, npmVersion, gitVersion] = await Promise.allSettled([
        this.executeCommand('node --version'),
        this.executeCommand('npm --version'),
        this.executeCommand('git --version')
      ]);

      return {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: nodeVersion.status === 'fulfilled' ? nodeVersion.value.stdout : 'Not available',
        npmVersion: npmVersion.status === 'fulfilled' ? npmVersion.value.stdout : 'Not available',
        gitVersion: gitVersion.status === 'fulfilled' ? gitVersion.value.stdout : 'Not available',
        osInfo: {
          type: os.type(),
          release: os.release(),
          hostname: os.hostname(),
          totalMemory: `${Math.round(os.totalmem() / 1024 / 1024 / 1024)}GB`,
          freeMemory: `${Math.round(os.freemem() / 1024 / 1024 / 1024)}GB`,
          cpus: os.cpus().length,
          uptime: `${Math.round(os.uptime() / 3600)}h`
        },
        workingDirectory: process.cwd(),
        processId: process.pid
      };
    } catch (error) {
      throw new Error(`Failed to get system info: ${error}`);
    }
  }

  /**
   * Run a script file
   */
  static async runScript(
    scriptPath: string,
    args: string[] = [],
    cwd: string = '.',
    timeout: number = 30000
  ): Promise<CommandResult> {
    try {
      // Determine interpreter based on file extension
      let interpreter = '';
      const ext = scriptPath.toLowerCase().split('.').pop();
      
      switch (ext) {
        case 'js':
        case 'mjs':
          interpreter = 'node';
          break;
        case 'py':
          interpreter = 'python';
          break;
        case 'sh':
          interpreter = process.platform === 'win32' ? 'bash' : 'sh';
          break;
        case 'bat':
        case 'cmd':
          interpreter = '';
          break;
        default:
          // Try to execute directly
          interpreter = '';
      }

      const command = interpreter ? 
        `${interpreter} ${scriptPath} ${args.join(' ')}` : 
        `${scriptPath} ${args.join(' ')}`;

      return await this.executeCommand(command, cwd, timeout);
    } catch (error) {
      throw new Error(`Failed to run script: ${error}`);
    }
  }

  /**
   * Kill a running process by internal ID
   */
  private static killProcessById(processId: string): boolean {
    const process = this.runningProcesses.get(processId);
    if (process && process.pid) {
      kill(process.pid);
      this.runningProcesses.delete(processId);
      return true;
    }
    return false;
  }

  /**
   * Kill all managed processes
   */
  static killAllManagedProcesses(): void {
    for (const [id, process] of this.runningProcesses) {
      if (process.pid) {
        kill(process.pid);
      }
      this.runningProcesses.delete(id);
    }
  }

  /**
   * Get list of managed processes
   */
  static getManagedProcesses(): string[] {
    return Array.from(this.runningProcesses.keys());
  }
}
