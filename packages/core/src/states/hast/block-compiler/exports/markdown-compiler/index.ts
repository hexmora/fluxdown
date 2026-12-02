import type { HastRoot } from '../../../../../typings';
import type { MarkdownCompilerInputs } from './type';
import type { ProcessorSnapshot } from './utils';

import { createProcessorSnapshot, isProcessorEqual } from './utils';

export * from './type';

const MAX_CACHED_PROCESSORS = 4;

/** Reuses prepared pipelines across recent plugin configurations and namespaces. */
export class MarkdownCompiler {
  static build(inputs: MarkdownCompilerInputs): HastRoot {
    const compiler = new MarkdownCompiler();

    return compiler.build(inputs);
  }

  private processors: ProcessorSnapshot[] = [];

  build(inputs: MarkdownCompilerInputs): HastRoot {
    const { text } = inputs;

    const { processor } = this.resolveProcessor(inputs);

    const mdast = processor.parse(text);

    return processor.runSync(mdast, text);
  }

  private resolveProcessor(inputs: MarkdownCompilerInputs): ProcessorSnapshot {
    const { processors } = this;

    const matchedIndex = processors.findIndex((snapshot) => isProcessorEqual(snapshot, inputs));

    if (matchedIndex !== -1) {
      const snapshot = processors[matchedIndex];

      if (matchedIndex > 0) {
        processors.splice(matchedIndex, 1);

        processors.unshift(snapshot);
      }

      return snapshot;
    }

    const snapshot = createProcessorSnapshot(inputs);

    processors.unshift(snapshot);

    if (processors.length > MAX_CACHED_PROCESSORS) {
      processors.pop();
    }

    return snapshot;
  }
}
