/** 单文件原型构建：不注入正式 DSH，不联网，不出售或发送记录。 */
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import type {Transpile} from './interface.ts';import {interfaceCss} from './interface.ts';
const ts=createRequire(import.meta.url)('typescript') as Transpile,root=import.meta.dirname;
function body(id:string){const result=ts.transpileModule(fs.readFileSync(path.join(root,id+'.ts'),'utf8'),{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,strict:true}});if(result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error(id+' 编译失败 '+JSON.stringify(result.diagnostics));return result.outputText.replace(/^"use strict";\nObject.defineProperty\(exports, "__esModule", \{ value: true \}\);\n/m,'').trim();}
const code=`'use strict';
const scenario={exports:{}},core={exports:{}},view={exports:{}};
{const exports=scenario.exports;const require=()=>scenario.exports;${body('scenario')}}
{const exports=core.exports;const require=()=>scenario.exports;${body('core')}}
{const exports=view.exports;const require=()=>core.exports;${body('view')}}
const state=core.exports.createModel();view.exports.mountWorkbench(document.getElementById('root'),state);
`;
const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'";
const html=['<!doctype html>','<html lang="zh-CN" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">','<meta http-equiv="Content-Security-Policy" content="'+policy+'">','<title>生意管家 · 第二版离线原型</title><style>'+interfaceCss+'</style></head>','<body><div id="root"></div><script>'+code.replace(/<\/script/gi,'<\\/script')+'</script></body></html>',''].join('\n');
fs.writeFileSync(path.join(root,'review.html'),html);process.stdout.write(`生成 ${Buffer.byteLength(html)} 字节离线原型。\n`);
