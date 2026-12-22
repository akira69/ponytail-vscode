const fs = require('node:fs');
const path = require('node:path');
const { filterSkillBodyForMode } = require('./ponytail-instructions.js');

const skillPath = path.join(__dirname, '..', 'vscode', 'skills', 'ponytail', 'SKILL.md');

function getPonytailInstructions(mode) {
  // Missing VS Code controls must fail the build. The optional hook handles this as no guidance.
  return 'PONYTAIL MODE ACTIVE — level: ' + mode + '\n\n' +
    filterSkillBodyForMode(fs.readFileSync(skillPath, 'utf8'), mode);
}

module.exports = { getPonytailInstructions };
