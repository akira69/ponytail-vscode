import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';

suite('Ponytail extension', () => {
  test('activates and contributes the mode command', async () => {
    const extension = vscode.extensions.getExtension('Finch13.ponytail-dietrichgebert-sync');
    assert.ok(extension);
    await extension.activate();
    const commands = await vscode.commands.getCommands(true);
    for (const name of ['setMode', 'menu', 'gain', 'debt', 'board']) {
      assert.ok(commands.includes('ponytail.' + name));
    }
    await vscode.commands.executeCommand('ponytail.gain');
  });
});
