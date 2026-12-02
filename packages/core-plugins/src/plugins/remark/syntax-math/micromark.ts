import type {
  Code,
  Construct,
  Effects,
  Extension,
  Previous,
  Resolver,
  State,
  Token,
  TokenizeContext,
  Tokenizer,
  TokenType,
} from 'micromark-util-types';

import { isUndefined, last } from '@fluxdown/utils';
import { markdownLineEnding, markdownSpace } from 'micromark-util-character';

declare module 'micromark-util-types' {
  interface CompileData {
    mathFlowOpen?: boolean;
  }

  interface TokenTypeMap {
    mathFlow: 'mathFlow';
    mathFlowFence: 'mathFlowFence';
    mathFlowFenceMeta: 'mathFlowFenceMeta';
    mathFlowFenceSequence: 'mathFlowFenceSequence';
    mathFlowValue: 'mathFlowValue';
    mathText: 'mathText';
    mathTextData: 'mathTextData';
    mathTextPadding: 'mathTextPadding';
    mathTextSequence: 'mathTextSequence';
  }
}

interface SpaceFactoryParams {
  effects: Effects;

  ok: State;

  type: TokenType;

  max?: number;
}

const DOLLAR = 36;

const SPACE = 32;

const createSpaceFactory = ({ effects, ok, type, max }: SpaceFactoryParams): State => {
  const limit = max ? max - 1 : Infinity;

  let size = 0;

  const prefix: State = (code: Code) => {
    if (markdownSpace(code) && size++ < limit) {
      effects.consume(code);

      return prefix;
    }

    effects.exit(type);

    return ok(code);
  };

  return (code: Code) => {
    if (markdownSpace(code)) {
      effects.enter(type);

      return prefix(code);
    }

    return ok(code);
  };
};

const tokenizeNonLazyContinuation: Tokenizer = function (effects, ok, nok) {
  const lineStart: State = (code) => {
    return this.parser.lazy[this.now().line] ? nok(code) : ok(code);
  };

  return (code) => {
    if (code === null) {
      return ok(code);
    }

    effects.enter('lineEnding');

    effects.consume(code);

    effects.exit('lineEnding');

    return lineStart;
  };
};

const nonLazyContinuation: Construct = {
  tokenize: tokenizeNonLazyContinuation,
  partial: true,
};

const tokenizeMathFenced: Tokenizer = function (effects, ok, nok) {
  const tail = last(this.events);

  const initialSize =
    tail && tail[1].type === 'linePrefix' ? tail[2].sliceSerialize(tail[1], true).length : 0;

  let sizeOpen = 0;

  const tokenizeClosingFence: Tokenizer = (closeEffects, closeOk, closeNok) => {
    let size = 0;

    const afterSequenceClose: State = (code) => {
      if (code === null || markdownLineEnding(code)) {
        closeEffects.exit('mathFlowFence');

        return closeOk(code);
      }

      return closeNok(code);
    };

    const sequenceClose: State = (code) => {
      if (code === DOLLAR) {
        size += 1;

        closeEffects.consume(code);

        return sequenceClose;
      }

      if (size < sizeOpen) {
        return closeNok(code);
      }

      closeEffects.exit('mathFlowFenceSequence');

      return createSpaceFactory({
        effects: closeEffects,
        ok: afterSequenceClose,
        type: 'whitespace',
      })(code);
    };

    const beforeSequenceClose: State = (code) => {
      closeEffects.enter('mathFlowFence');

      closeEffects.enter('mathFlowFenceSequence');

      return sequenceClose(code);
    };

    const disabled = this.parser.constructs.disable.null ?? [];

    return createSpaceFactory({
      effects: closeEffects,
      ok: beforeSequenceClose,
      type: 'linePrefix',
      max: disabled.includes('codeIndented') ? undefined : 4,
    });
  };

  const after: State = (code) => {
    effects.exit('mathFlow');

    return ok(code);
  };

  const contentChunk: State = (code) => {
    if (code === null || markdownLineEnding(code)) {
      effects.exit('mathFlowValue');

      return beforeContentChunk(code);
    }

    effects.consume(code);

    return contentChunk;
  };

  const beforeContentChunk: State = (code) => {
    if (code === null) {
      return after(code);
    }

    if (markdownLineEnding(code)) {
      return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
    }

    effects.enter('mathFlowValue');

    return contentChunk(code);
  };

  const contentStart: State = (code) => {
    return (
      initialSize
        ? createSpaceFactory({
            effects,
            ok: beforeContentChunk,
            type: 'linePrefix',
            max: initialSize + 1,
          })
        : beforeContentChunk
    )(code);
  };

  const beforeNonLazyContinuation: State = (code) => {
    return effects.attempt(
      { tokenize: tokenizeClosingFence, partial: true },
      after,
      contentStart,
    )(code);
  };

  const metaAfter: State = (code) => {
    effects.exit('mathFlowFence');

    if (this.interrupt) {
      return ok(code);
    }

    return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
  };

  const meta: State = (code) => {
    if (code === null || markdownLineEnding(code)) {
      effects.exit('chunkString');

      effects.exit('mathFlowFenceMeta');

      return metaAfter(code);
    }

    if (code === DOLLAR) {
      return nok(code);
    }

    effects.consume(code);

    return meta;
  };

  const metaBefore: State = (code) => {
    if (code === null || markdownLineEnding(code)) {
      return metaAfter(code);
    }

    effects.enter('mathFlowFenceMeta');

    effects.enter('chunkString', { contentType: 'string' });

    return meta(code);
  };

  const sequenceOpen: State = (code) => {
    if (code === DOLLAR) {
      effects.consume(code);

      sizeOpen += 1;

      return sequenceOpen;
    }

    if (sizeOpen < 2) {
      return nok(code);
    }

    effects.exit('mathFlowFenceSequence');

    return createSpaceFactory({ effects, ok: metaBefore, type: 'whitespace' })(code);
  };

  return (code) => {
    effects.enter('mathFlow');

    effects.enter('mathFlowFence');

    effects.enter('mathFlowFenceSequence');

    return sequenceOpen(code);
  };
};

const mathFlow: Construct = {
  tokenize: tokenizeMathFenced,
  concrete: true,
  name: 'mathFlow',
};

const resolveMathText: Resolver = (events) => {
  let tailExitIndex = events.length - 4;

  let headEnterIndex = 3;

  let index: number;

  let enter: number | undefined;

  const headEvent = events[headEnterIndex];

  const tailEvent = events[tailExitIndex];

  if (
    headEvent &&
    tailEvent &&
    (headEvent[1].type === 'lineEnding' || headEvent[1].type === 'space') &&
    (tailEvent[1].type === 'lineEnding' || tailEvent[1].type === 'space')
  ) {
    index = headEnterIndex;

    while (++index < tailExitIndex) {
      if (events[index]?.[1].type === 'mathTextData') {
        tailEvent[1].type = 'mathTextPadding';

        headEvent[1].type = 'mathTextPadding';

        headEnterIndex += 2;

        tailExitIndex -= 2;

        break;
      }
    }
  }

  index = headEnterIndex - 1;

  tailExitIndex += 1;

  while (++index <= tailExitIndex) {
    const current = events[index];

    if (isUndefined(enter)) {
      if (index !== tailExitIndex && current?.[1].type !== 'lineEnding') {
        enter = index;
      }
    } else if (index === tailExitIndex || current?.[1].type === 'lineEnding') {
      const enterEvent = events[enter];

      const prevEvent = events[index - 1];

      if (enterEvent) {
        enterEvent[1].type = 'mathTextData';

        if (index !== enter + 2 && prevEvent) {
          enterEvent[1].end = prevEvent[1].end;

          events.splice(enter + 2, index - enter - 2);

          tailExitIndex -= index - enter - 2;

          index = enter + 2;
        }
      }

      enter = undefined;
    }
  }

  return events;
};

const previousDollar: Previous = function (this: TokenizeContext, code) {
  const tail = last(this.events);

  return code !== DOLLAR || tail?.[1].type === 'characterEscape';
};

const tokenizeMathText: Tokenizer = function (effects, ok, nok) {
  let sizeOpen = 0;

  let size = 0;

  let token: Token;

  const data: State = (code) => {
    if (code === null || code === SPACE || code === DOLLAR || markdownLineEnding(code)) {
      effects.exit('mathTextData');

      return between(code);
    }

    effects.consume(code);

    return data;
  };

  const sequenceClose: State = (code) => {
    if (code === DOLLAR) {
      effects.consume(code);

      size += 1;

      return sequenceClose;
    }

    if (size === sizeOpen) {
      effects.exit('mathTextSequence');

      effects.exit('mathText');

      return ok(code);
    }

    token.type = 'mathTextData';

    return data(code);
  };

  const between: State = (code) => {
    if (code === null) {
      return nok(code);
    }

    if (code === DOLLAR) {
      token = effects.enter('mathTextSequence');

      size = 0;

      return sequenceClose(code);
    }

    if (code === SPACE) {
      effects.enter('space');

      effects.consume(code);

      effects.exit('space');

      return between;
    }

    if (markdownLineEnding(code)) {
      effects.enter('lineEnding');

      effects.consume(code);

      effects.exit('lineEnding');

      return between;
    }

    effects.enter('mathTextData');

    return data(code);
  };

  const sequenceOpen: State = (code) => {
    if (code === DOLLAR) {
      effects.consume(code);

      sizeOpen += 1;

      return sequenceOpen;
    }

    effects.exit('mathTextSequence');

    return between(code);
  };

  return (code) => {
    effects.enter('mathText');

    effects.enter('mathTextSequence');

    return sequenceOpen(code);
  };
};

const mathText: Construct = {
  tokenize: tokenizeMathText,
  resolve: resolveMathText,
  previous: previousDollar,
  name: 'mathText',
};

/** Self-contained micromark math syntax extension without pulling KaTeX into core-plugins. */
export const mathSyntax = (): Extension => {
  return {
    flow: { [DOLLAR]: mathFlow },
    text: { [DOLLAR]: mathText },
  };
};
