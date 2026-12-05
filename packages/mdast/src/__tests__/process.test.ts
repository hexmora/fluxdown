import type {
  BlockContent,
  Blockquote,
  DefinitionContent,
  Root,
  RootContent,
  ThematicBreak,
} from 'mdast';

import { processMdast, type ProcessMdastParams } from '../process';

declare module 'mdast' {
  interface Data {
    id?: string;
  }
}

type NodeLike = {
  type: string;
  data?: unknown;
};

type BlockChild = BlockContent | DefinitionContent;

type VisitOptions = Pick<ProcessMdastParams<Root | RootContent>, 'order' | 'rightFirst'>;

const root = (children: BlockChild[]): Root => ({
  type: 'root',
  data: { id: 'root' },
  children,
});

const branch = (id: string, children: BlockChild[]): Blockquote => ({
  type: 'blockquote',
  data: { id },
  children,
});

const leaf = (id: string): ThematicBreak => ({
  type: 'thematicBreak',
  data: { id },
});

const nodeId = (node: NodeLike) => {
  const data = node.data as { id?: string } | undefined;

  return data?.id ?? node.type;
};

const collectVisits = (ast: Root | RootContent, options?: VisitOptions) => {
  const visits: string[] = [];

  processMdast({
    node: ast,
    runner: ({ node }) => {
      visits.push(nodeId(node));
    },
    ...options,
  });

  return visits;
};

describe('processMdast', () => {
  test('visits nodes in depth-first pre-order from left to right by default', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast)).toEqual(['root', 'a', 'quote', 'b', 'c', 'd']);
  });

  test('visits right siblings first while keeping pre-order parent-child order', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast, { rightFirst: true })).toEqual(['root', 'd', 'quote', 'c', 'b', 'a']);
  });

  test('visits children before parents in post-order', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast, { order: 'post' })).toEqual(['a', 'b', 'c', 'quote', 'd', 'root']);
  });

  test('visits right siblings first in post-order', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast, { order: 'post', rightFirst: true })).toEqual([
      'd',
      'c',
      'b',
      'quote',
      'a',
      'root',
    ]);
  });

  test('visits non-leaf nodes on the second encounter in in-order traversal', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast, { order: 'in' })).toEqual(['a', 'root', 'b', 'quote', 'c', 'd']);
  });

  test('visits right siblings first in in-order traversal', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);

    expect(collectVisits(ast, { order: 'in', rightFirst: true })).toEqual([
      'd',
      'root',
      'c',
      'quote',
      'b',
      'a',
    ]);
  });

  test('reports parent, parent chain, and live index for each visit', () => {
    const ast = root([branch('outer', [leaf('before'), branch('inner', [leaf('target')])])]);
    const metadata: Record<
      string,
      {
        index: number | undefined;
        parent: string | undefined;
        parents: string[];
      }
    > = {};

    processMdast({
      node: ast,
      runner: ({ node, index, parent, parents }) => {
        metadata[nodeId(node)] = {
          index,
          parent: parent ? nodeId(parent) : undefined,
          parents: parents.map(nodeId),
        };
      },
    });

    expect(metadata.root).toEqual({
      index: undefined,
      parent: undefined,
      parents: [],
    });
    expect(metadata.outer).toEqual({
      index: 0,
      parent: 'root',
      parents: ['root'],
    });
    expect(metadata.inner).toEqual({
      index: 1,
      parent: 'outer',
      parents: ['outer', 'root'],
    });
    expect(metadata.target).toEqual({
      index: 0,
      parent: 'inner',
      parents: ['inner', 'outer', 'root'],
    });
  });

  test('visits a standalone non-parent node', () => {
    expect(collectVisits(leaf('single'))).toEqual(['single']);
  });

  test('breaks traversal synchronously when break is called', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b'), leaf('c')]), leaf('d')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, break: breakWalk }) => {
        visits.push(nodeId(node));

        if (nodeId(node) === 'quote') {
          breakWalk();
        }
      },
    });

    expect(visits).toEqual(['root', 'a', 'quote']);
  });

  test('breaks post-order traversal before later ancestors and siblings', () => {
    const ast = root([leaf('a'), branch('quote', [leaf('b')]), leaf('d')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, break: breakWalk }) => {
        visits.push(nodeId(node));

        if (nodeId(node) === 'quote') {
          breakWalk();
        }
      },
      order: 'post',
    });

    expect(visits).toEqual(['a', 'b', 'quote']);
  });

  test('skips descendants in pre-order traversal with skipTree', () => {
    const ast = root([branch('skipped', [leaf('a'), leaf('b')]), branch('visited', [leaf('c')])]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, skipTree }) => {
        visits.push(nodeId(node));

        if (nodeId(node) === 'skipped') {
          skipTree();
        }
      },
    });

    expect(visits).toEqual(['root', 'skipped', 'visited', 'c']);
  });

  test('does not skip already-visited descendants in post-order traversal with skipTree', () => {
    const ast = root([branch('quote', [leaf('a')]), leaf('b')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, skipTree }) => {
        visits.push(nodeId(node));

        if (nodeId(node) === 'quote') {
          skipTree();
        }
      },
      order: 'post',
    });

    expect(visits).toEqual(['a', 'quote', 'b', 'root']);
  });

  test('requires break and skipTree to be called during traversal', () => {
    const ast = root([leaf('a')]);
    let breakAfterTraversal: (() => void) | undefined;
    let skipTreeAfterTraversal: (() => void) | undefined;

    processMdast({
      node: ast,
      runner: ({ break: breakWalk, skipTree }) => {
        breakAfterTraversal = breakWalk;
        skipTreeAfterTraversal = skipTree;
      },
    });

    expect(typeof breakAfterTraversal).toBe('function');
    expect(typeof skipTreeAfterTraversal).toBe('function');
    expect(() => {
      breakAfterTraversal?.();
    }).toThrow('processMdast: break must be called during a visit');
    expect(() => {
      skipTreeAfterTraversal?.();
    }).toThrow('processMdast: skipTree must be called during a visit');
  });

  test('inserts siblings after the current node without visiting them in pre-order traversal', () => {
    const ast = root([leaf('a'), leaf('b')]);
    const visits: string[] = [];
    const indices: Record<string, number | undefined> = {};

    processMdast({
      node: ast,
      runner: ({ node, index, insertNext }) => {
        const id = nodeId(node);
        visits.push(id);
        indices[id] = index;

        if (id === 'a') {
          insertNext([leaf('x'), leaf('y')]);
        }
      },
    });

    expect(visits).toEqual(['root', 'a', 'b']);
    expect(ast.children.map(nodeId)).toEqual(['a', 'x', 'y', 'b']);
    expect(indices).toMatchObject({
      a: 0,
      b: 3,
    });
  });

  test('replaces the current node without visiting replacements in pre-order traversal', () => {
    const ast = root([leaf('a'), leaf('b')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, insertNext }) => {
        const id = nodeId(node);
        visits.push(id);

        if (id === 'a') {
          insertNext([leaf('x'), leaf('y')], true);
        }
      },
    });

    expect(visits).toEqual(['root', 'a', 'b']);
    expect(ast.children.map(nodeId)).toEqual(['x', 'y', 'b']);
  });

  test('ignores insertions requested for the root node', () => {
    const ast = root([leaf('a')]);

    processMdast({
      node: ast,
      runner: ({ node, insertNext }) => {
        if (nodeId(node) === 'root') {
          insertNext([leaf('x')]);
        }
      },
    });

    expect(ast.children.map(nodeId)).toEqual(['a']);
  });

  test('does not visit a scheduled node that was removed before its turn', () => {
    const ast = root([leaf('a'), leaf('b'), leaf('c')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, parent }) => {
        const id = nodeId(node);
        visits.push(id);

        if (id === 'a' && parent) {
          const index = parent.children.findIndex((child) => nodeId(child) === 'b');

          parent.children.splice(index, 1);
        }
      },
    });

    expect(visits).toEqual(['root', 'a', 'c']);
    expect(ast.children.map(nodeId)).toEqual(['a', 'c']);
  });

  test('includes siblings inserted before a parent is revisited in post-order traversal', () => {
    const ast = root([leaf('a'), leaf('b')]);
    const visits: string[] = [];

    processMdast({
      node: ast,
      runner: ({ node, insertNext }) => {
        const id = nodeId(node);
        visits.push(id);

        if (id === 'a') {
          insertNext([leaf('x')]);
        }
      },
      order: 'post',
    });

    expect(visits).toEqual(['a', 'b', 'x', 'root']);
    expect(ast.children.map(nodeId)).toEqual(['a', 'x', 'b']);
  });
});

test.each(['pre', 'post', 'in'] as const)(
  'boundary / MDAST shared and circular reference / %s',
  (order) => {
    const leafNode = leaf('leaf');
    const shared = branch('shared', [leafNode]);
    const parent = branch('parent', [shared]);
    const ast = root([parent, shared]);
    // Fail explicitly if a traversal repeatedly snapshots the same back edge.
    let snapshots = 0;
    Object.defineProperty(shared, 'children', {
      get() {
        if (++snapshots > 40) throw new Error('repeated snapshot of cyclic MDAST');
        return [leafNode, parent];
      },
    });
    const visits: string[] = [];

    processMdast({
      node: ast,
      order,
      runner: ({ node, break: stop }) => {
        visits.push(nodeId(node));
        if (visits.length > 10) stop();
      },
    });

    expect(visits.filter((id) => id === 'root')).toHaveLength(1);
    expect(visits.filter((id) => id === 'shared')).toHaveLength(2);
    expect(visits.filter((id) => id === 'leaf')).toHaveLength(2);
    expect(visits.filter((id) => id === 'parent')).toHaveLength(2);
  },
);

test('boundary / MDAST wide tree avoids argument limits', () => {
  const children = Array.from({ length: 140_000 }, (_, index) => leaf(String(index)));
  let count = 0;
  processMdast({
    node: root(children),
    runner: () => {
      count += 1;
    },
  });
  expect(count).toBe(children.length + 1);
});

test('boundary / MDAST detached branch descendants are skipped', () => {
  const ast = root([leaf('first'), branch('detached', [leaf('orphan')]), leaf('last')]);
  const visits: string[] = [];
  processMdast({
    node: ast,
    runner: ({ node }) => {
      visits.push(nodeId(node));
      if (nodeId(node) === 'first') ast.children.splice(1, 1);
    },
  });
  expect(visits).toEqual(['root', 'first', 'last']);
});

test('boundary / MDAST visit actions close when a callback throws', () => {
  let stop: (() => void) | undefined;
  expect(() =>
    processMdast({
      node: root([]),
      runner: ({ break: action }) => {
        stop = action;
        throw new Error('runner error');
      },
    }),
  ).toThrow('runner error');
  expect(() => stop?.()).toThrow('processMdast: break must be called during a visit');
});

test.each([false, true])('boundary / MDAST large insertion with replace=%s', (replace) => {
  const inserted = Array.from({ length: 140_000 }, () => leaf('inserted'));
  const ast = root([leaf('first'), leaf('last')]);
  const visits: string[] = [];

  processMdast({
    node: ast,
    runner: ({ node, insertNext }) => {
      const id = nodeId(node);
      visits.push(id);

      if (id === 'first') {
        insertNext(inserted, replace);
      }
    },
  });

  expect(visits).toEqual(['root', 'first', 'last']);
  expect(ast.children).toHaveLength(inserted.length + (replace ? 1 : 2));
  expect(ast.children[replace ? 0 : 1]).toBe(inserted[0]);
  expect(ast.children.at(-1)).toMatchObject({ data: { id: 'last' } });
});

test('cross / MDAST / a filtered parent skips its back edge and reports live positions', () => {
  const shared = branch('shared', []);
  const first = leaf('first');
  const last = leaf('last');
  shared.children.push(first, shared, last);
  const visits: (string | number | undefined)[][] = [];

  processMdast({
    node: root([shared]),
    allows: 'thematicBreak',
    runner: ({ node, parent, index, break: stop }) => {
      // Bound the historical cyclic traversal when the same fixture runs on origin/main.
      if (visits.length > 3) {
        stop();
        return;
      }

      visits.push([nodeId(node), nodeId(parent!), index]);

      if (node === first) {
        parent!.children.unshift(leaf('new'));
      }
    },
  });

  expect(visits).toEqual([
    ['first', 'shared', 0],
    ['last', 'shared', 3],
  ]);
});
