import * as chokidar from 'chokidar';
import { WatcherEvent } from '../types/index.js';

export class FileWatcher {
  private watchers = new Map<string, chokidar.FSWatcher>();
  private callbacks = new Map<string, (event: WatcherEvent) => void>();

  /**
   * Start watching a directory or file
   */
  startWatching(
    path: string,
    callback: (event: WatcherEvent) => void,
    options: {
      recursive?: boolean;
      ignoreInitial?: boolean;
      ignored?: string | RegExp | ((path: string) => boolean);
    } = {}
  ): string {
    const watcherId = `watcher_${Date.now()}_${Math.random()}`;
    
    const watcherOptions = {
      persistent: true,
      ignoreInitial: options.ignoreInitial ?? true,
      ignored: options.ignored || /node_modules|\.git/,
      ...options
    };

    const watcher = chokidar.watch(path, watcherOptions);

    // Set up event handlers
    watcher
      .on('add', (filePath, stats) => {
        callback({
          type: 'add',
          path: filePath,
          stats
        });
      })
      .on('change', (filePath, stats) => {
        callback({
          type: 'change',
          path: filePath,
          stats
        });
      })
      .on('unlink', (filePath) => {
        callback({
          type: 'unlink',
          path: filePath
        });
      })
      .on('addDir', (dirPath, stats) => {
        callback({
          type: 'addDir',
          path: dirPath,
          stats
        });
      })
      .on('unlinkDir', (dirPath) => {
        callback({
          type: 'unlinkDir',
          path: dirPath
        });
      });

    this.watchers.set(watcherId, watcher);
    this.callbacks.set(watcherId, callback);

    return watcherId;
  }

  /**
   * Stop watching a specific watcher
   */
  stopWatching(watcherId: string): boolean {
    const watcher = this.watchers.get(watcherId);
    if (watcher) {
      watcher.close();
      this.watchers.delete(watcherId);
      this.callbacks.delete(watcherId);
      return true;
    }
    return false;
  }

  /**
   * Stop all watchers
   */
  stopAllWatchers(): void {
    for (const [id, watcher] of this.watchers) {
      watcher.close();
      this.watchers.delete(id);
      this.callbacks.delete(id);
    }
  }

  /**
   * Get list of active watchers
   */
  getActiveWatchers(): string[] {
    return Array.from(this.watchers.keys());
  }

  /**
   * Get watcher info
   */
  getWatcherInfo(watcherId: string): any {
    const watcher = this.watchers.get(watcherId);
    if (watcher) {
      return {
        id: watcherId,
        watchedPaths: watcher.getWatched(),
        active: true
      };
    }
    return null;
  }
}

// Global file watcher instance
export const globalFileWatcher = new FileWatcher();
