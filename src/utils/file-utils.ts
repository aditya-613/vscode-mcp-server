import fs from 'fs-extra';
import * as path from 'path';
import { glob } from 'glob';
import { FileInfo } from '../types/index.js';

export class FileUtils {
  // Memory safety constants
  private static readonly MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB limit
  private static readonly MAX_SEARCH_RESULTS = 1000;
  private static readonly MAX_RECURSION_DEPTH = 20;
  private static readonly CHUNK_SIZE = 64 * 1024; // 64KB chunks for streaming

  /**
   * Get file or directory information with memory safety
   */
  static async getFileInfo(filePath: string): Promise<FileInfo | null> {
    try {
      const stats = await fs.stat(filePath);
      const name = path.basename(filePath);
      
      return {
        name,
        path: filePath,
        type: stats.isDirectory() ? 'directory' : 'file',
        size: stats.isFile() ? stats.size : undefined,
        modified: stats.mtime,
        permissions: stats.mode.toString(8)
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * List files and directories with memory protection and depth limits
   */
  static async listFiles(dirPath: string, recursive: boolean = false, maxDepth: number = 5): Promise<FileInfo[]> {
    try {
      // Normalize path and check existence
      const normalizedPath = path.resolve(dirPath);
      if (!await this.exists(normalizedPath)) {
        throw new Error(`Directory ${dirPath} does not exist`);
      }

      const fileInfos: FileInfo[] = [];
      const processedPaths = new Set<string>(); // Prevent infinite loops
      
      if (recursive) {
        await this._listFilesRecursive(normalizedPath, fileInfos, processedPaths, 0, maxDepth);
      } else {
        await this._listFilesFlat(normalizedPath, fileInfos);
      }

      return fileInfos.sort((a, b) => {
        // Directories first, then files
        if (a.type !== b.type) {
          return a.type === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
    } catch (error) {
      throw new Error(`Failed to list files in ${dirPath}: ${error}`);
    }
  }

  /**
   * Recursive file listing with depth protection and memory management
   */
  private static async _listFilesRecursive(
    dirPath: string, 
    fileInfos: FileInfo[], 
    processedPaths: Set<string>,
    currentDepth: number,
    maxDepth: number
  ): Promise<void> {
    // Prevent infinite recursion and memory exhaustion
    if (currentDepth >= maxDepth || processedPaths.has(dirPath) || fileInfos.length > this.MAX_SEARCH_RESULTS) {
      return;
    }

    processedPaths.add(dirPath);

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        
        // Skip if we've already processed this path (prevents symlink loops)
        if (processedPaths.has(fullPath)) {
          continue;
        }

        const info = await this.getFileInfo(fullPath);
        if (info) {
          fileInfos.push(info);
          
          // Recursively process directories
          if (info.type === 'directory') {
            await this._listFilesRecursive(fullPath, fileInfos, processedPaths, currentDepth + 1, maxDepth);
          }
        }

        // Memory safety check - prevent excessive memory usage
        if (fileInfos.length > this.MAX_SEARCH_RESULTS) {
          console.warn(`File listing stopped at ${this.MAX_SEARCH_RESULTS} items to prevent memory exhaustion`);
          break;
        }
      }
    } catch (error) {
      console.warn(`Warning: Could not read directory ${dirPath}: ${error}`);
    }
  }

  /**
   * Flat file listing for non-recursive operations
   */
  private static async _listFilesFlat(dirPath: string, fileInfos: FileInfo[]): Promise<void> {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      const info = await this.getFileInfo(fullPath);
      if (info) {
        fileInfos.push(info);
      }
    }
  }

  /**
   * Read file content with size checks and streaming for large files
   */
  static async readFile(filePath: string, encoding: string = 'utf8', maxSize?: number): Promise<string> {
    try {
      const actualMaxSize = maxSize || this.MAX_FILE_SIZE;
      
      // Check file size first to prevent memory issues
      const stats = await fs.stat(filePath);
      if (stats.size > actualMaxSize) {
        throw new Error(`File size (${stats.size} bytes) exceeds maximum allowed size (${actualMaxSize} bytes). Use streaming for large files.`);
      }

      if (encoding === 'base64') {
        const buffer = await fs.readFile(filePath);
        return buffer.toString('base64');
      }
      
      return await fs.readFile(filePath, encoding as BufferEncoding);
    } catch (error) {
      throw new Error(`Failed to read file ${filePath}: ${error}`);
    }
  }

  /**
   * Read file in chunks for large files (streaming approach)
   */
  static async readFileStream(filePath: string, encoding: string = 'utf8', maxSize?: number): Promise<string> {
    try {
      const actualMaxSize = maxSize || this.MAX_FILE_SIZE;
      const stats = await fs.stat(filePath);
      
      if (stats.size > actualMaxSize) {
        throw new Error(`File size exceeds maximum allowed size`);
      }

      return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let totalSize = 0;
        
        const stream = fs.createReadStream(filePath, { 
          highWaterMark: this.CHUNK_SIZE 
        });

        stream.on('data', (chunk: Buffer) => {
          totalSize += chunk.length;
          if (totalSize > actualMaxSize) {
            stream.destroy();
            reject(new Error('File size exceeds limit during streaming'));
            return;
          }
          chunks.push(chunk);
        });

        stream.on('end', () => {
          const buffer = Buffer.concat(chunks);
          if (encoding === 'base64') {
            resolve(buffer.toString('base64'));
          } else {
            resolve(buffer.toString(encoding as BufferEncoding));
          }
        });

        stream.on('error', reject);
      });
    } catch (error) {
      throw new Error(`Failed to stream file ${filePath}: ${error}`);
    }
  }

  /**
   * Write file content with directory creation and validation
   */
  static async writeFile(filePath: string, content: string, encoding: string = 'utf8'): Promise<void> {
    try {
      // Ensure parent directory exists
      await fs.ensureDir(path.dirname(filePath));
      
      if (encoding === 'base64') {
        const buffer = Buffer.from(content, 'base64');
        await fs.writeFile(filePath, buffer);
      } else {
        await fs.writeFile(filePath, content, encoding as BufferEncoding);
      }
    } catch (error) {
      throw new Error(`Failed to write file ${filePath}: ${error}`);
    }
  }

  /**
   * Copy file or directory with progress and error handling
   */
  static async copy(src: string, dest: string): Promise<void> {
    try {
      // Check source exists
      if (!await this.exists(src)) {
        throw new Error(`Source ${src} does not exist`);
      }

      // Ensure destination directory exists
      await fs.ensureDir(path.dirname(dest));
      
      await fs.copy(src, dest, {
        overwrite: false, // Prevent accidental overwrites
        errorOnExist: true
      });
    } catch (error) {
      throw new Error(`Failed to copy ${src} to ${dest}: ${error}`);
    }
  }

  /**
   * Move file or directory with validation
   */
  static async move(src: string, dest: string): Promise<void> {
    try {
      if (!await this.exists(src)) {
        throw new Error(`Source ${src} does not exist`);
      }

      await fs.ensureDir(path.dirname(dest));
      await fs.move(src, dest);
    } catch (error) {
      throw new Error(`Failed to move ${src} to ${dest}: ${error}`);
    }
  }

  /**
   * Delete file or directory with safety checks
   */
  static async delete(filePath: string): Promise<void> {
    try {
      if (!await this.exists(filePath)) {
        throw new Error(`Path ${filePath} does not exist`);
      }

      await fs.remove(filePath);
    } catch (error) {
      throw new Error(`Failed to delete ${filePath}: ${error}`);
    }
  }

  /**
   * Create directory with proper error handling
   */
  static async createDirectory(dirPath: string): Promise<void> {
    try {
      await fs.ensureDir(dirPath);
    } catch (error) {
      throw new Error(`Failed to create directory ${dirPath}: ${error}`);
    }
  }

  /**
   * Check if path exists
   */
  static async exists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get file size safely
   */
  static async getSize(filePath: string): Promise<number> {
    try {
      const stats = await fs.stat(filePath);
      return stats.size;
    } catch (error) {
      throw new Error(`Failed to get size of ${filePath}: ${error}`);
    }
  }

  /**
   * Search for text in files with memory protection and result limits
   */
  static async searchInFiles(
    pattern: string, 
    directory: string, 
    filePattern: string = '**/*',
    caseSensitive: boolean = false,
    maxResults: number = 100
  ): Promise<Array<{ file: string; line: number; column: number; match: string; context: string }>> {
    try {
      const results: Array<{ file: string; line: number; column: number; match: string; context: string }> = [];
      const regex = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
      
      // Use glob with limits to prevent memory issues
      const files = await glob(filePattern, { 
        cwd: directory,
        nodir: true,
        absolute: true,
        maxDepth: this.MAX_RECURSION_DEPTH
      });

      // Limit the number of files to process
      const limitedFiles = files.slice(0, 500); // Max 500 files to search
      
      for (const file of limitedFiles) {
        if (results.length >= maxResults) {
          break; // Stop when we reach the result limit
        }

        try {
          // Check file size before reading
          const stats = await fs.stat(file);
          if (stats.size > this.MAX_FILE_SIZE) {
            continue; // Skip very large files
          }

          const content = await this.readFile(file, 'utf8', this.MAX_FILE_SIZE);
          const lines = content.split('\n');
          
          for (let lineIndex = 0; lineIndex < lines.length && results.length < maxResults; lineIndex++) {
            const line = lines[lineIndex];
            let match;
            
            // Reset regex lastIndex to avoid issues with global flag
            regex.lastIndex = 0;
            
            while ((match = regex.exec(line)) !== null && results.length < maxResults) {
              results.push({
                file,
                line: lineIndex + 1,
                column: match.index + 1,
                match: match[0],
                context: line.trim()
              });
              
              // Prevent infinite loops with global regex
              if (!regex.global) break;
            }
          }
        } catch (fileError) {
          // Skip files that can't be read (binary files, permission issues, etc.)
          continue;
        }
      }

      return results;
    } catch (error) {
      throw new Error(`Failed to search in files: ${error}`);
    }
  }

  /**
   * Cleanup method to force garbage collection (if needed)
   */
  static forceCleanup(): void {
    if (global.gc) {
      global.gc();
    }
  }
}
