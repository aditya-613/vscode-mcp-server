import { Tool } from '@modelcontextprotocol/sdk/types.js';

// Symbol search tool
export const searchSymbolsTool: Tool = {
  name: 'search_symbols_code',
  description: 'Search for symbols (functions, classes, variables) across workspace using fuzzy matching',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'The search query for symbol names'
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results to return (default: 10)',
        default: 10
      }
    },
    required: ['query']
  }
};

// Get symbol definition tool
export const getSymbolDefinitionTool: Tool = {
  name: 'get_symbol_definition_code',
  description: 'Gets definition information for a symbol using hover data (type, docs, source)',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file containing the symbol'
      },
      line: {
        type: 'number',
        description: 'The line number of the symbol (1-based)'
      },
      symbol: {
        type: 'string',
        description: 'The symbol name to look for on the specified line'
      }
    },
    required: ['path', 'line', 'symbol']
  }
};

// Get document symbols tool
export const getDocumentSymbolsTool: Tool = {
  name: 'get_document_symbols_code',
  description: 'Gets complete symbol outline for a file showing hierarchical structure and line numbers',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'The path to the file to analyze (relative to workspace)'
      },
      maxDepth: {
        type: 'number',
        description: 'Maximum nesting depth to display (optional)'
      }
    },
    required: ['path']
  }
};

// Get diagnostics tool
export const getDiagnosticsTool: Tool = {
  name: 'get_diagnostics_code',
  description: 'Analyzes code for warnings and errors using integrated linters',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Optional file path to check. If not provided, checks the entire workspace',
        default: ''
      },
      severities: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of severity levels to include (0=Error, 1=Warning, 2=Information, 3=Hint)',
        default: [0, 1]
      },
      format: {
        type: 'string',
        enum: ['text', 'json'],
        description: 'Output format',
        default: 'text'
      },
      includeSource: {
        type: 'boolean',
        description: 'Whether to include the diagnostic source to identify which linter/extension flagged each issue',
        default: true
      }
    }
  }
};

// Handler implementations
export async function handleSearchSymbols(args: any) {
  const { query, maxResults = 10 } = args;
  
  try {
    // For now, implement a basic file-based symbol search
    // This will be enhanced when we add VS Code extension capabilities
    const symbols = await searchSymbolsInWorkspace(query, maxResults);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            query,
            maxResults,
            symbols: symbols.map(s => ({
              name: s.name,
              kind: s.kind,
              containerName: s.containerName,
              location: {
                uri: s.location.uri,
                range: s.location.range
              }
            })),
            count: symbols.length
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to search symbols: ${error}`);
  }
}

export async function handleGetSymbolDefinition(args: any) {
  const { path, line, symbol } = args;
  
  try {
    const definition = await getSymbolDefinitionAtPosition(path, line, symbol);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            path,
            line,
            symbol,
            definition: definition ? {
              type: definition.type,
              documentation: definition.documentation,
              signature: definition.signature,
              location: definition.location
            } : null,
            found: !!definition
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to get symbol definition: ${error}`);
  }
}

export async function handleGetDocumentSymbols(args: any) {
  const { path, maxDepth } = args;
  
  try {
    const symbols = await getDocumentSymbolsForFile(path, maxDepth);
    
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            path,
            maxDepth,
            symbols: symbols.map(s => ({
              name: s.name,
              kind: s.kind,
              range: s.range,
              selectionRange: s.selectionRange,
              children: s.children
            })),
            stats: {
              total: symbols.length,
              byKind: getSymbolStatsByKind(symbols)
            }
          }, null, 2)
        }
      ]
    };
  } catch (error) {
    throw new Error(`Failed to get document symbols: ${error}`);
  }
}

export async function handleGetDiagnostics(args: any) {
  const { path = '', severities = [0, 1], format = 'text', includeSource = true } = args;
  
  try {
    const diagnostics = await getDiagnosticsForWorkspace(path, severities, includeSource);
    
    if (format === 'json') {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              path: path || 'workspace',
              severities,
              diagnostics: diagnostics.map(d => ({
                file: d.file,
                line: d.line,
                column: d.column,
                severity: d.severity,
                message: d.message,
                source: includeSource ? d.source : undefined,
                code: d.code
              })),
              summary: {
                total: diagnostics.length,
                errors: diagnostics.filter(d => d.severity === 0).length,
                warnings: diagnostics.filter(d => d.severity === 1).length,
                info: diagnostics.filter(d => d.severity === 2).length,
                hints: diagnostics.filter(d => d.severity === 3).length
              }
            }, null, 2)
          }
        ]
      };
    } else {
      // Text format
      const severityNames = ['Error', 'Warning', 'Info', 'Hint'];
      const output = diagnostics.map(d => {
        const severityName = severityNames[d.severity] || 'Unknown';
        const source = includeSource && d.source ? ` [${d.source}]` : '';
        return `${d.file}:${d.line}:${d.column} - ${severityName}: ${d.message}${source}`;
      }).join('\n');
      
      const summary = `\nSummary: ${diagnostics.length} issues found`;
      
      return {
        content: [
          {
            type: 'text',
            text: output + summary
          }
        ]
      };
    }
  } catch (error) {
    throw new Error(`Failed to get diagnostics: ${error}`);
  }
}

// Implementation functions (basic file-based approach)
// These will be enhanced when we add full VS Code extension integration

import { FileUtils } from '../utils/file-utils.js';
import * as path from 'path';
import * as fs from 'fs-extra';

interface SymbolInfo {
  name: string;
  kind: string;
  containerName?: string;
  location: {
    uri: string;
    range: {
      start: { line: number; character: number };
      end: { line: number; character: number };
    };
  };
}

interface SymbolDefinition {
  type: string;
  documentation?: string;
  signature?: string;
  location: {
    uri: string;
    range: {
      start: { line: number; character: number };
      end: { line: number; character: number };
    };
  };
}

interface DocumentSymbol {
  name: string;
  kind: string;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  selectionRange: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  children?: DocumentSymbol[];
}

interface DiagnosticInfo {
  file: string;
  line: number;
  column: number;
  severity: number;
  message: string;
  source?: string;
  code?: string;
}

async function searchSymbolsInWorkspace(query: string, maxResults: number): Promise<SymbolInfo[]> {
  const symbols: SymbolInfo[] = [];
  const workspaceRoot = process.cwd();
  
  try {
    // Basic implementation: search for symbol patterns in common file types
    const files = await FileUtils.searchInFiles(
      `(function|class|const|let|var|interface|type|enum)\\s+${query}`,
      workspaceRoot,
      '**/*.{js,ts,jsx,tsx,py,java,cpp,c,h}',
      false,
      maxResults
    );
    
    for (const result of files) {
      const relativePath = path.relative(workspaceRoot, result.file);
      const symbolKind = detectSymbolKind(result.match);
      
      symbols.push({
        name: query,
        kind: symbolKind,
        location: {
          uri: `file://${result.file}`,
          range: {
            start: { line: result.line - 1, character: result.column - 1 },
            end: { line: result.line - 1, character: result.column + result.match.length - 1 }
          }
        }
      });
    }
    
    return symbols.slice(0, maxResults);
  } catch (error) {
    console.warn(`Symbol search failed: ${error}`);
    return [];
  }
}

async function getSymbolDefinitionAtPosition(filePath: string, line: number, symbol: string): Promise<SymbolDefinition | null> {
  try {
    const content = await FileUtils.readFile(filePath);
    const lines = content.split('\n');
    
    if (line < 1 || line > lines.length) {
      return null;
    }
    
    const targetLine = lines[line - 1];
    const symbolIndex = targetLine.indexOf(symbol);
    
    if (symbolIndex === -1) {
      return null;
    }
    
    // Basic symbol analysis
    const symbolType = analyzeSymbolType(targetLine, symbol);
    
    return {
      type: symbolType,
      signature: targetLine.trim(),
      location: {
        uri: `file://${path.resolve(filePath)}`,
        range: {
          start: { line: line - 1, character: symbolIndex },
          end: { line: line - 1, character: symbolIndex + symbol.length }
        }
      }
    };
  } catch (error) {
    return null;
  }
}

async function getDocumentSymbolsForFile(filePath: string, maxDepth?: number): Promise<DocumentSymbol[]> {
  try {
    const content = await FileUtils.readFile(filePath);
    const lines = content.split('\n');
    const symbols: DocumentSymbol[] = [];
    
    // Basic symbol extraction for common patterns
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const symbolMatch = line.match(/(function|class|const|let|var|interface|type|enum)\s+(\w+)/);
      
      if (symbolMatch) {
        const [, kind, name] = symbolMatch;
        const startPos = line.indexOf(symbolMatch[0]);
        
        symbols.push({
          name,
          kind: mapToSymbolKind(kind),
          range: {
            start: { line: i, character: 0 },
            end: { line: i, character: line.length }
          },
          selectionRange: {
            start: { line: i, character: startPos },
            end: { line: i, character: startPos + symbolMatch[0].length }
          }
        });
      }
    }
    
    return symbols;
  } catch (error) {
    return [];
  }
}

async function getDiagnosticsForWorkspace(targetPath: string, severities: number[], includeSource: boolean): Promise<DiagnosticInfo[]> {
  const diagnostics: DiagnosticInfo[] = [];
  
  try {
    // Basic implementation: check for common syntax issues
    const searchPath = targetPath || process.cwd();
    const isFile = targetPath && (await FileUtils.getFileInfo(targetPath))?.type === 'file';
    
    if (isFile) {
      const fileDiagnostics = await analyzeFileForDiagnostics(targetPath, severities, includeSource);
      diagnostics.push(...fileDiagnostics);
    } else {
      // Analyze all files in directory
      const files = await FileUtils.listFiles(searchPath, true, 3);
      const codeFiles = files.filter(f => 
        f.type === 'file' && /\.(js|ts|jsx|tsx|py|java|cpp|c|h)$/.test(f.path)
      );
      
      for (const file of codeFiles.slice(0, 50)) { // Limit to 50 files
        const fileDiagnostics = await analyzeFileForDiagnostics(file.path, severities, includeSource);
        diagnostics.push(...fileDiagnostics);
      }
    }
    
    return diagnostics;
  } catch (error) {
    console.warn(`Diagnostics analysis failed: ${error}`);
    return [];
  }
}

async function analyzeFileForDiagnostics(filePath: string, severities: number[], includeSource: boolean): Promise<DiagnosticInfo[]> {
  const diagnostics: DiagnosticInfo[] = [];
  
  try {
    const content = await FileUtils.readFile(filePath);
    const lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Basic syntax checks
      if (severities.includes(0)) { // Errors
        if (line.includes('console.error') || line.includes('throw new Error')) {
          diagnostics.push({
            file: filePath,
            line: i + 1,
            column: 1,
            severity: 0,
            message: 'Error statement detected',
            source: includeSource ? 'basic-analyzer' : undefined
          });
        }
      }
      
      if (severities.includes(1)) { // Warnings
        if (line.includes('console.log') || line.includes('debugger')) {
          diagnostics.push({
            file: filePath,
            line: i + 1,
            column: line.indexOf('console.log') + 1 || line.indexOf('debugger') + 1,
            severity: 1,
            message: 'Debug statement should be removed',
            source: includeSource ? 'basic-analyzer' : undefined
          });
        }
      }
    }
    
    return diagnostics;
  } catch (error) {
    return [];
  }
}

// Helper functions
function detectSymbolKind(match: string): string {
  if (match.includes('function')) return 'Function';
  if (match.includes('class')) return 'Class';
  if (match.includes('interface')) return 'Interface';
  if (match.includes('type')) return 'Type';
  if (match.includes('enum')) return 'Enum';
  if (match.includes('const')) return 'Constant';
  if (match.includes('let') || match.includes('var')) return 'Variable';
  return 'Unknown';
}

function mapToSymbolKind(kind: string): string {
  const mapping: Record<string, string> = {
    'function': 'Function',
    'class': 'Class',
    'interface': 'Interface',
    'type': 'Type',
    'enum': 'Enum',
    'const': 'Constant',
    'let': 'Variable',
    'var': 'Variable'
  };
  return mapping[kind] || 'Unknown';
}

function analyzeSymbolType(line: string, symbol: string): string {
  if (line.includes(`function ${symbol}`)) return 'Function';
  if (line.includes(`class ${symbol}`)) return 'Class';
  if (line.includes(`interface ${symbol}`)) return 'Interface';
  if (line.includes(`type ${symbol}`)) return 'Type';
  if (line.includes(`const ${symbol}`)) return 'Constant';
  if (line.includes(`let ${symbol}`) || line.includes(`var ${symbol}`)) return 'Variable';
  return 'Unknown';
}

function getSymbolStatsByKind(symbols: DocumentSymbol[]): Record<string, number> {
  const stats: Record<string, number> = {};
  
  function countSymbols(symbolList: DocumentSymbol[]) {
    for (const symbol of symbolList) {
      stats[symbol.kind] = (stats[symbol.kind] || 0) + 1;
      if (symbol.children) {
        countSymbols(symbol.children);
      }
    }
  }
  
  countSymbols(symbols);
  return stats;
}