import fs from 'node:fs';
import { examplesMarkdown } from '../travel/prompts.mjs';

for (const name of ['README.md', 'AI-START.md']) {
  const path = new URL('../' + name, import.meta.url);
  const text = fs.readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  const block = /<!-- city-prompts:start -->[\s\S]*?<!-- city-prompts:end -->/;
  if (!block.test(text)) throw Error('找不到範例區塊 ' + name);
  fs.writeFileSync(
    path,
    text.replace(
      block,
      () => '<!-- city-prompts:start -->\n\n' + examplesMarkdown() + '\n\n<!-- city-prompts:end -->'
    )
  );
}
