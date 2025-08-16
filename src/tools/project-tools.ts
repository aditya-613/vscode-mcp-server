import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { FileUtils } from '../utils/file-utils.js';
import * as path from 'path';

export const analyzeProjectTool: Tool = {
  name: 'analyze_project',
  description: 'Analyze project structure and provide insights about the codebase',
  inputSchema: {
    type: 'object',
    properties: {
      directory: {
        type: 'string',
        description: 'The project directory to analyze',
        default: '.'
      },
      includeHidden: {
        type: 'boolean',
        description: 'Whether to include hidden files and directories',
        default: false
      },
      maxDepth: {
        type: 'number',
        description: 'Maximum directory depth to analyze',
        default: 5
      }
    }
  }
};

export async function handleAnalyzeProject(args: any) {
  const { directory = '.', includeHidden = false, maxDepth = 5 } = args;
  
  try {
    const files = await FileUtils.listFiles(directory, true);
    
    // Filter by depth and hidden files
    const filteredFiles = files.filter(file => {
      const relativePath = path.relative(directory, file.path);
      const depth = relativePath.split(path.sep).length;
      
      if (depth > maxDepth) return false;
      if (!includeHidden && file.name.startsWith('.')) return false;
      
      return true;
    });
    
    // Analyze file types
    const fileTypes: Record<string, number> = {};
    const directories: string[] = [];
    const codeFiles: string[] = [];
    const configFiles: string[] = [];
    let totalSize = 0;
    
    for (const file of filteredFiles) {
      if (file.type === 'directory') {
        directories.push(file.path);
      } else {
        const ext = path.extname(file.name).toLowerCase();
        fileTypes[ext] = (fileTypes[ext] || 0) + 1;
        
        if (file.size) {
          totalSize += file.size;
        }
        
        // Categorize files
        if (isCodeFile(ext)) {
          codeFiles.push(file.path);
        }
        
        if (isConfigFile(file.name, ext)) {
          configFiles.push(file.path);
        }
      }
    }
    
    // Calculate metrics
    const metrics = {
      totalFiles: filteredFiles.filter(f => f.type === 'file').length,
      totalDirectories: directories.length,
      totalSize,
      fileTypes,
      codeFileCount: codeFiles.length,
      configFileCount: configFiles.length,
      averageFileSize: totalSize / filteredFiles.filter(f => f.type === 'file').length || 0
    };
    
    // Detect project type
    const projectType = detectProjectType(filteredFiles);
    
    // Find important files
    const importantFiles = findImportantFiles(filteredFiles);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            directory,
            projectType,
            metrics,
            importantFiles,
            structure: {
              directories: directories.slice(0, 20), // Limit for readability
              codeFiles: codeFiles.slice(0, 50),
              configFiles
            },
            analysis: generateProjectAnalysis(metrics, projectType, importantFiles)
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to analyze project: ${error}`);
  }
}

export const getProjectStatsTool: Tool = {
  name: 'get_project_stats',
  description: 'Get detailed statistics about the project codebase',
  inputSchema: {
    type: 'object',
    properties: {
      directory: {
        type: 'string',
        description: 'The project directory to analyze',
        default: '.'
      },
      includeTests: {
        type: 'boolean',
        description: 'Whether to include test files in statistics',
        default: true
      }
    }
  }
};

export async function handleGetProjectStats(args: any) {
  const { directory = '.', includeTests = true } = args;
  
  try {
    const files = await FileUtils.listFiles(directory, true);
    const codeFiles = files.filter(f => f.type === 'file' && isCodeFile(path.extname(f.name)));
    
    let totalLines = 0;
    let totalCodeLines = 0;
    let totalCommentLines = 0;
    let totalBlankLines = 0;
    const languageStats: Record<string, any> = {};
    
    for (const file of codeFiles) {
      if (!includeTests && isTestFile(file.name)) {
        continue;
      }
      
      try {
        const content = await FileUtils.readFile(file.path);
        const lines = content.split('\n');
        const ext = path.extname(file.name).toLowerCase();
        
        const fileStats = analyzeFileContent(content, ext);
        
        totalLines += lines.length;
        totalCodeLines += fileStats.codeLines;
        totalCommentLines += fileStats.commentLines;
        totalBlankLines += fileStats.blankLines;
        
        if (!languageStats[ext]) {
          languageStats[ext] = {
            files: 0,
            lines: 0,
            codeLines: 0,
            commentLines: 0,
            blankLines: 0
          };
        }
        
        languageStats[ext].files++;
        languageStats[ext].lines += lines.length;
        languageStats[ext].codeLines += fileStats.codeLines;
        languageStats[ext].commentLines += fileStats.commentLines;
        languageStats[ext].blankLines += fileStats.blankLines;
      } catch {
        // Skip files that can't be read
      }
    }
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            directory,
            includeTests,
            summary: {
              totalFiles: codeFiles.length,
              totalLines,
              totalCodeLines,
              totalCommentLines,
              totalBlankLines,
              codeToCommentRatio: totalCommentLines ? totalCodeLines / totalCommentLines : 0
            },
            languageStats,
            insights: generateCodeInsights(totalLines, totalCodeLines, totalCommentLines, languageStats)
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to get project stats: ${error}`);
  }
}

export const findDependenciesTool: Tool = {
  name: 'find_dependencies',
  description: 'Find and analyze project dependencies',
  inputSchema: {
    type: 'object',
    properties: {
      directory: {
        type: 'string',
        description: 'The project directory to analyze',
        default: '.'
      }
    }
  }
};

export async function handleFindDependencies(args: any) {
  const { directory = '.' } = args;
  
  try {
    const files = await FileUtils.listFiles(directory, true);
    const dependencies: Record<string, any> = {};
    
    // Look for common dependency files
    const dependencyFiles = [
      'package.json',
      'requirements.txt',
      'Pipfile',
      'Cargo.toml',
      'go.mod',
      'composer.json',
      'Gemfile',
      'pom.xml',
      'build.gradle'
    ];
    
    for (const file of files) {
      if (file.type === 'file' && dependencyFiles.includes(file.name)) {
        try {
          const content = await FileUtils.readFile(file.path);
          dependencies[file.name] = parseDependencyFile(file.name, content);
        } catch {
          // Skip files that can't be read
        }
      }
    }
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            directory,
            dependencyFiles: Object.keys(dependencies),
            dependencies,
            summary: generateDependencySummary(dependencies)
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to find dependencies: ${error}`);
  }
}

// Helper functions
function isCodeFile(ext: string): boolean {
  const codeExtensions = [
    '.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h', '.hpp',
    '.cs', '.php', '.rb', '.go', '.rs', '.swift', '.kt', '.scala', '.clj',
    '.hs', '.elm', '.ml', '.fs', '.vb', '.pl', '.r', '.m', '.mm'
  ];
  return codeExtensions.includes(ext.toLowerCase());
}

function isConfigFile(name: string, ext: string): boolean {
  const configFiles = [
    'package.json', 'tsconfig.json', 'webpack.config.js', '.eslintrc',
    '.prettierrc', 'babel.config.js', 'jest.config.js', 'vite.config.js',
    'rollup.config.js', 'tailwind.config.js', 'next.config.js'
  ];
  
  const configExtensions = ['.config', '.json', '.yaml', '.yml', '.toml', '.ini'];
  
  return configFiles.includes(name) || 
         configExtensions.some(e => name.includes(e)) ||
         name.startsWith('.') && configExtensions.includes(ext);
}

function isTestFile(name: string): boolean {
  return name.includes('.test.') || name.includes('.spec.') || 
         name.includes('_test.') || name.includes('_spec.') ||
         name.includes('/test/') || name.includes('/tests/') ||
         name.includes('__tests__');
}

function detectProjectType(files: any[]): string[] {
  const types: string[] = [];
  const fileNames = files.map(f => f.name);
  
  if (fileNames.includes('package.json')) types.push('Node.js/JavaScript');
  if (fileNames.includes('tsconfig.json')) types.push('TypeScript');
  if (fileNames.includes('requirements.txt') || fileNames.includes('setup.py')) types.push('Python');
  if (fileNames.includes('Cargo.toml')) types.push('Rust');
  if (fileNames.includes('go.mod')) types.push('Go');
  if (fileNames.includes('pom.xml') || fileNames.includes('build.gradle')) types.push('Java');
  if (fileNames.includes('Gemfile')) types.push('Ruby');
  if (fileNames.includes('composer.json')) types.push('PHP');
  if (fileNames.some(name => name.endsWith('.csproj') || name.endsWith('.sln'))) types.push('C#/.NET');
  
  return types.length ? types : ['Unknown'];
}

function findImportantFiles(files: any[]): Record<string, string[]> {
  const important: Record<string, string[]> = {
    documentation: [],
    configuration: [],
    build: [],
    deployment: []
  };
  
  for (const file of files) {
    const name = file.name.toLowerCase();
    
    if (name.includes('readme') || name.includes('doc') || name.endsWith('.md')) {
      important.documentation.push(file.path);
    }
    
    if (isConfigFile(file.name, path.extname(file.name))) {
      important.configuration.push(file.path);
    }
    
    if (name.includes('build') || name.includes('webpack') || name.includes('rollup') || 
        name.includes('vite') || name.includes('babel') || name.includes('jest')) {
      important.build.push(file.path);
    }
    
    if (name.includes('docker') || name.includes('deploy') || name.includes('ci') || 
        name.includes('github') || name.includes('gitlab')) {
      important.deployment.push(file.path);
    }
  }
  
  return important;
}

function analyzeFileContent(content: string, ext: string): any {
  const lines = content.split('\n');
  let codeLines = 0;
  let commentLines = 0;
  let blankLines = 0;
  
  const commentPatterns = getCommentPatterns(ext);
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    if (!trimmed) {
      blankLines++;
    } else if (commentPatterns.some(pattern => pattern.test(trimmed))) {
      commentLines++;
    } else {
      codeLines++;
    }
  }
  
  return { codeLines, commentLines, blankLines };
}

function getCommentPatterns(ext: string): RegExp[] {
  const patterns: RegExp[] = [];
  
  // Single line comments
  if (['.js', '.ts', '.jsx', '.tsx', '.java', '.c', '.cpp', '.cs', '.go', '.rs', '.swift'].includes(ext)) {
    patterns.push(/^\/\//);
  }
  
  if (['.py', '.rb', '.sh'].includes(ext)) {
    patterns.push(/^#/);
  }
  
  // Multi-line comments (simplified)
  patterns.push(/^\/\*/, /^\*/);
  
  return patterns;
}

function generateProjectAnalysis(metrics: any, projectType: string[], importantFiles: any): string[] {
  const insights: string[] = [];
  
  insights.push(`Project appears to be: ${projectType.join(', ')}`);
  insights.push(`Contains ${metrics.totalFiles} files in ${metrics.totalDirectories} directories`);
  insights.push(`Total codebase size: ${(metrics.totalSize / 1024).toFixed(2)} KB`);
  
  if (metrics.codeFileCount > 0) {
    insights.push(`Code files: ${metrics.codeFileCount} (${((metrics.codeFileCount / metrics.totalFiles) * 100).toFixed(1)}%)`);
  }
  
  if (importantFiles.documentation.length > 0) {
    insights.push(`Documentation files found: ${importantFiles.documentation.length}`);
  }
  
  return insights;
}

function generateCodeInsights(totalLines: number, codeLines: number, commentLines: number, languageStats: any): string[] {
  const insights: string[] = [];
  
  insights.push(`Total lines of code: ${totalLines.toLocaleString()}`);
  insights.push(`Code-to-comment ratio: ${commentLines ? (codeLines / commentLines).toFixed(2) : 'No comments'}`);
  
  const languages = Object.keys(languageStats).sort((a, b) => languageStats[b].lines - languageStats[a].lines);
  if (languages.length > 0) {
    insights.push(`Primary language: ${languages[0]} (${languageStats[languages[0]].lines} lines)`);
  }
  
  return insights;
}

function parseDependencyFile(fileName: string, content: string): any {
  try {
    switch (fileName) {
      case 'package.json':
        const pkg = JSON.parse(content);
        return {
          dependencies: pkg.dependencies || {},
          devDependencies: pkg.devDependencies || {},
          scripts: pkg.scripts || {}
        };
      
      case 'requirements.txt':
        return {
          dependencies: content.split('\n')
            .filter(line => line.trim() && !line.startsWith('#'))
            .reduce((acc, line) => {
              const [name] = line.split('==');
              acc[name.trim()] = line.includes('==') ? line.split('==')[1] : 'latest';
              return acc;
            }, {} as Record<string, string>)
        };
      
      default:
        return { raw: content };
    }
  } catch {
    return { raw: content };
  }
}

function generateDependencySummary(dependencies: any): any {
  const summary: any = {};
  
  for (const [file, deps] of Object.entries(dependencies)) {
    if (typeof deps === 'object' && deps && 'dependencies' in deps) {
      const depsObj = deps as any;
      summary[file] = {
        dependencyCount: depsObj.dependencies ? Object.keys(depsObj.dependencies).length : 0,
        devDependencyCount: depsObj.devDependencies ? Object.keys(depsObj.devDependencies).length : 0
      };
    }
  }
  
  return summary;
}
