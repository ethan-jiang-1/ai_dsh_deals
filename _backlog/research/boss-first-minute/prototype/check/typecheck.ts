/** 离线原型源码的严格类型检查；不进入正式产品类型门禁。 */
import ts from 'typescript';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const at=['scenario','core','view','interface','package'].map(n=>path.join(root,n+'.ts'));
const opts:ts.CompilerOptions={strict:true,noEmit:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,allowImportingTsExtensions:true,skipLibCheck:true,lib:['lib.es2022.d.ts','lib.dom.d.ts'],types:['node'],noUnusedLocals:true};
const prog=ts.createProgram(at,opts),ds=ts.getPreEmitDiagnostics(prog).filter(d=>d.category===ts.DiagnosticCategory.Error);
for(const d of ds)console.error(d.file?.fileName??'unknown',d.start===undefined?'':ts.getLineAndCharacterOfPosition(d.file!,d.start),ts.flattenDiagnosticMessageText(d.messageText,'\n'));
console.log('error count',ds.length);if(ds.length)process.exitCode=1;
