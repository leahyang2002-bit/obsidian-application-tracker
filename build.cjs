const fs=require('node:fs')
fs.writeFileSync('main.js',require('node:module').stripTypeScriptTypes(fs.readFileSync('main.ts','utf8'),{mode:'transform'}))
