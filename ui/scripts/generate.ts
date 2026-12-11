// Writes the text models of all three renderers from src/workflow/do.json.
// LikeC4: likec4/do.c4 (read by the Vite plugin).
// Archify: build/archify/do.workflow.json, then public/archify/do.html via the Archify CLI.
// Archify is not on npm: set ARCHIFY_BIN to bin/archify.mjs of a clone of github.com/tt-a1i/archify.
// Without ARCHIFY_BIN the committed public/archify/do.html stays as it is.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { doWorkflow } from '../src/workflow/model.ts'
import { toArchify } from '../src/workflow/toArchify.ts'
import { toLikec4 } from '../src/workflow/toLikec4.ts'

mkdirSync('likec4', { recursive: true })
writeFileSync('likec4/do.c4', toLikec4(doWorkflow))

const output = 'public/archify/do.html'
mkdirSync('build/archify', { recursive: true })
writeFileSync('build/archify/do.workflow.json', JSON.stringify(toArchify(doWorkflow, output), null, 2))

const bin = process.env.ARCHIFY_BIN
if (bin) {
  mkdirSync('public/archify', { recursive: true })
  execFileSync('node', [bin, 'finalize', 'workflow', 'build/archify/do.workflow.json', output, '--quality', 'standard', '--json'], {
    stdio: 'inherit',
  })
}
console.log('generated: likec4/do.c4, build/archify/do.workflow.json' + (bin ? `, ${output}` : ''))
