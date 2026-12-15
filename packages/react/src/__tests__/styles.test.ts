import path from 'node:path';
import * as sass from 'sass';

const reactDir = path.resolve(__dirname, '..');
const reactPluginsDir = path.resolve(__dirname, '../../../react-plugins/src');

const compileScss = (filePath: string) =>
  sass.compile(filePath, {
    importers: [
      {
        findFileUrl(url) {
          if (url === '@prefix') {
            return new URL(`file://${path.join(reactPluginsDir, 'styles/_prefix.scss')}`);
          }

          return null;
        },
      },
    ],
  }).css;

describe('default React stylesheets', () => {
  test('compile visually hidden footnotes label', () => {
    const css = compileScss(path.join(reactDir, 'styles/index.module.scss'));

    expect(css).toMatch(/\.root\s+:global\(\.footnotes\)\s+>\s+h2:global\(\.sr-only\)/);
    expect(css).toContain('clip-path: inset(50%);');
  });

  test('compile resilient list markers, item-level inheritance, and task-list checkbox sizing', () => {
    const css = compileScss(
      path.join(reactPluginsDir, 'plugins/list/slot/list/renderer/index.module.scss'),
    );

    expect(css).toContain('list-style-position: outside;');
    expect(css).toContain('.root:where(ul)');
    expect(css).toContain('list-style-type: disc;');
    expect(css).toContain('.root:where(ol)');
    expect(css).toContain('list-style-type: decimal;');
    expect(css).toContain(':where(.root) .root:where(ul)');
    expect(css).toContain('list-style-type: circle;');
    expect(css).toContain(':where(.root .root) .root:where(ul)');
    expect(css).toContain('list-style-type: square;');
    expect(css).toContain('list-style: inherit;');
    expect(css).toContain('list-style: none;');
    expect(css).toContain('box-sizing: content-box;');
  });

  test('compile inline image layout, contextual strong color, and safe Pele centering', () => {
    const imageCss = compileScss(
      path.join(reactPluginsDir, 'plugins/image/slot/image/renderer/index.module.scss'),
    );
    const strongCss = compileScss(
      path.join(reactPluginsDir, 'plugins/strong/slot/strong/renderer/index.module.scss'),
    );
    const peleCss = compileScss(
      path.join(
        reactPluginsDir,
        'plugins/code-pele/slot/code-pele/renderer/components/pele/index.module.scss',
      ),
    );

    expect(imageCss).not.toContain(':only-child');
    expect(imageCss).toContain('display: inline-block;');
    expect(strongCss).toContain('color: inherit;');
    expect(peleCss).not.toContain('justify-content: center;');
    expect(peleCss).toContain('margin-inline: auto;');
  });
});
