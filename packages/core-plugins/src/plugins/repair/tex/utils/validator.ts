import { has, isUndefined, last } from '@fluxdown/utils';

const toSet = (words: string): Set<string> => new Set(words.split(' '));

const ZERO_ARG_COMMANDS = toSet(
  'Alpha And Bbbk Beta Box Bumpeq Cap Chi Colonapprox Coloneq Coloneqq Colonsim Complex Cup ' +
    'DOTSB DOTSI DOTSX Dagger Darr Delta Diamond Doteq Downarrow Epsilon Eqcolon Eqqcolon Eta ' +
    'Finv Game Gamma Harr Huge Im Iota Join KaTeX Kappa LARGE LaTeX Lambda Large Larr Leftarrow ' +
    'Leftrightarrow Lleftarrow Longleftarrow Longleftrightarrow Longrightarrow Lrarr Lsh Mu N Nu ' +
    'Omega Omicron P Phi Pi Pr Psi R Rarr Re Reals Rho Rightarrow Rrightarrow Rsh S Sigma Subset ' +
    'Supset Tau TeX Theta Uarr Uparrow Updownarrow Upsilon Vdash Vert Vvdash Xi Z Zeta alef ' +
    'alefsym aleph allowbreak alpha amalg angle angln approx approxcolon approxcoloncolon ' +
    'approxeq arccos arcctg arcsin arctan arctg arg argmax argmin ast asymp backepsilon ' +
    'backprime backsim backsimeq backslash barwedge because beta beth between bf bigcap bigcirc ' +
    'bigcup bigodot bigoplus bigotimes bigsqcup bigstar bigtriangledown bigtriangleup biguplus ' +
    'bigvee bigwedge blacklozenge blacksquare blacktriangle blacktriangledown blacktriangleleft ' +
    'blacktriangleright bmod bot bowtie boxdot boxminus boxplus boxtimes bull bullet bumpeq cal ' +
    'cap cdot cdotp cdots centerdot ch checkmark chi circ circeq circlearrowleft ' +
    'circlearrowright circledR circledS circledast circledcirc circleddash clubs clubsuit cnums ' +
    'colon colonapprox coloncolon coloncolonapprox coloncolonequals coloncolonminus ' +
    'coloncolonsim coloneq coloneqq colonequals colonminus colonsim complement cong coprod ' +
    'copyright cos cosec cosh cot cotg coth csc ctg cth cup curlyeqprec curlyeqsucc curlyvee ' +
    'curlywedge curvearrowleft curvearrowright dArr dag dagger daleth darr dashleftarrow ' +
    'dashrightarrow dashv dblcolon ddag ddagger ddots deg degree delta det diagdown diagup ' +
    'diamond diamonds diamondsuit digamma dim displaystyle div divideontimes doteq doteqdot ' +
    'dotplus dots dotsb dotsc dotsi dotsm dotso dotsx doublebarwedge doublecap doublecup ' +
    'downarrow downdownarrows downharpoonleft downharpoonright ell empty emptyset enskip ' +
    'enspace epsilon eqcirc eqcolon eqqcolon eqsim eqslantgtr eqslantless equalscolon ' +
    'equalscoloncolon equiv eta eth exist exists exp expandafter fallingdotseq flat ' +
    'footnotesize forall frown gamma gcd ge geq geqq geqslant gets gg ggg gggtr gimel gnapprox ' +
    'gneq gneqq gnsim gt gtrapprox gtrdot gtreqless gtreqqless gtrless gtrsim gvertneqq hArr ' +
    'harr hbar hearts heartsuit hom hookleftarrow hookrightarrow hslash huge iff iiint iint ' +
    'image imageof imath impliedby implies in inf infin infty injlim int intercal intop iota ' +
    'isin it jmath kappa ker lArr lBrace lVert lambda land lang langle large larr lbrace ' +
    'lbrack lceil ldotp ldots le leadsto leftarrow leftarrowtail leftharpoondown leftharpoonup ' +
    'leftleftarrows leftrightarrow leftrightarrows leftrightharpoons leftrightsquigarrow ' +
    'leftthreetimes leq leqq leqslant lessapprox lessdot lesseqgtr lesseqqgtr lessgtr lesssim ' +
    'lfloor lg lgroup lhd lim liminf limsup ll llbracket llcorner lll llless lmoustache ln ' +
    'lnapprox lneq lneqq lnot lnsim log longleftarrow longleftrightarrow longmapsto ' +
    'longrightarrow looparrowleft looparrowright lor lozenge lparen lq lrArr lrarr lrcorner lt ' +
    'ltimes lvert lvertneqq maltese mapsto mathellipsis mathsterling mathstrut max ' +
    'measuredangle medspace mho mid min minuscolon minuscoloncolon minuso models mp mu multimap ' +
    'nLeftarrow nLeftrightarrow nRightarrow nVDash nVdash nabla natnums natural ncong ne nearrow ' +
    'neg negmedspace negthickspace negthinspace neq newline nexists ngeq ngeqq ngeqslant ngtr ' +
    'ni nleftarrow nleftrightarrow nleq nleqq nleqslant nless nmid nobreak nobreakspace noexpand ' +
    'nonumber normalsize not notag notin notni nparallel nprec npreceq nrightarrow nshortmid ' +
    'nshortparallel nsim nsubseteq nsubseteqq nsucc nsucceq nsupseteq nsupseteqq ntriangleleft ' +
    'ntrianglelefteq ntriangleright ntrianglerighteq nu nvDash nvdash nwarrow odot oiiint oiint ' +
    'oint omega omicron ominus oplus ordinarycolon origof oslash otimes owns parallel partial ' +
    'perp phi pi pitchfork plim plusmn pm pounds prec precapprox preccurlyeq preceq precnapprox ' +
    'precneqq precnsim precsim prime prod projlim propto psi qquad quad rArr rBrace rVert rang ' +
    'rangle rarr ratio rbrace rbrack rceil real reals relax restriction rfloor rgroup rhd rho ' +
    'rightarrow rightarrowtail rightharpoondown rightharpoonup rightleftarrows rightleftharpoons ' +
    'rightrightarrows rightsquigarrow rightthreetimes risingdotseq rm rmoustache rparen rq ' +
    'rrbracket rtimes rvert scriptscriptstyle scriptsize scriptstyle sdot searrow sec sect ' +
    'setminus sf sh sharp shortmid shortparallel sigma sim simcolon simcoloncolon simeq sin ' +
    'sinh sixptsize small smallfrown smallint smallsetminus smallsmile smile space spades ' +
    'spadesuit sphericalangle sqcap sqcup sqsubset sqsubseteq sqsupset sqsupseteq square star ' +
    'sub sube subset subseteq subseteqq subsetneq subsetneqq succ succapprox succcurlyeq ' +
    'succeq succnapprox succneqq succnsim succsim sum sup supe supset supseteq supseteqq ' +
    'supsetneq supsetneqq surd swarrow tan tanh tau textstyle tg th therefore theta thetasym ' +
    'thickapprox thicksim thickspace thinspace times tiny to top triangle triangledown ' +
    'triangleleft trianglelefteq triangleq triangleright trianglerighteq tt twoheadleftarrow ' +
    'twoheadrightarrow uArr uarr ulcorner unlhd unrhd uparrow updownarrow upharpoonleft ' +
    'upharpoonright uplus upsilon upuparrows urcorner vDash varDelta varGamma varLambda ' +
    'varOmega varPhi varPi varPsi varSigma varTheta varUpsilon varXi varepsilon varinjlim ' +
    'varkappa varliminf varlimsup varnothing varphi varpi varprojlim varpropto varrho varsigma ' +
    'varsubsetneq varsubsetneqq varsupsetneq varsupsetneqq vartheta vartriangle ' +
    'vartriangleleft vartriangleright varvdots vcentcolon vdash vdots vee veebar vert wedge ' +
    'weierp wp wr xi yen zeta Relbar relbar idotsint iiiint',
);

const ONE_ARG_MATH_COMMANDS = toSet(
  'Bbb Bra Braket Ket Overrightarrow Set acute angl bar bcancel blue blueA blueB blueC blueD ' +
    'blueE bm bold boldsymbol boxed bra braket breve cancel check clap ddddot dddot ddot dot ' +
    'frak goldA goldB goldC goldD goldE grave gray grayA grayB grayC grayD grayE grayF grayG ' +
    'grayH grayI green greenA greenB greenC greenD greenE hat hphantom kaBlue kaGreen ket llap ' +
    'maroonA maroonB maroonC maroonD maroonE mathbb mathbf mathbin mathcal mathclap mathclose ' +
    'mathfrak mathinner mathit mathllap mathnormal mathop mathopen mathord mathpunct mathrel ' +
    'mathring mathrlap mathrm mathscr mathsf mathsfit mathtt mintA mintB mintC mod ' +
    'operatorname operatornamewithlimits orange overbrace overbracket overgroup overleftarrow ' +
    'overleftharpoon overleftrightarrow overline overlinesegment overrightarrow overrightharpoon ' +
    'phantom phase pink pmb pmod pod purple purpleA purpleB purpleC purpleD purpleE red redA ' +
    'redB redC redD redE rlap set substack tealA tealB tealC tealD tealE tilde underbar ' +
    'underbrace underbracket undergroup underleftarrow underleftrightarrow underline ' +
    'underlinesegment underrightarrow utilde vcenter vec vphantom widecheck widehat widetilde ' +
    'xcancel',
);

const ONE_ARG_OPT_MATH_COMMANDS = toSet(
  'smash sqrt xLeftarrow xLeftrightarrow xRightarrow xhookleftarrow xhookrightarrow xleftarrow ' +
    'xleftequilibrium xleftharpoondown xleftharpoonup xleftrightarrow xleftrightharpoons ' +
    'xlongequal xmapsto xrightarrow xrightequilibrium xrightharpoondown xrightharpoonup ' +
    'xrightleftarrows xrightleftharpoons xtofrom xtwoheadleftarrow xtwoheadrightarrow',
);

const ONE_ARG_TEXT_COMMANDS = toSet(
  'emph fbox hbox mbox tag text textbf textit textmd textnormal textrm textsf texttt textup',
);

const TWO_ARG_MATH_COMMANDS = toSet(
  'TextOrMath binom cfrac dbinom dfrac frac overset stackrel tbinom tfrac underset',
);

const COLOR_COMMANDS = toSet('color');
const COLOR_TEXT_COMMANDS = toSet('textcolor colorbox');
const DIMENSION_COMMANDS = toSet('hspace hskip kern mkern mskip');
const DELIM_SIZERS = toSet(
  'big Big bigg Bigg bigl Bigl biggl Biggl bigr Bigr biggr Biggr bigm Bigm biggm Biggm',
);
const INFIX_COMMANDS = toSet('over atop choose brace brack');
const LIMITABLE_COMMANDS = toSet(
  'Pr arccos arcctg arcsin arctan arctg arg argmax argmin bigcap bigcup bigodot bigoplus ' +
    'bigotimes bigsqcup biguplus bigvee bigwedge ch coprod cos cosec cosh cot cotg coth csc ctg ' +
    'cth deg det dim exp gcd hom iiint iint inf injlim int intop ker lg lim liminf limsup ln ' +
    'log max min oiiint oiint oint plim prod projlim sec sh sin sinh smallint sum sup tan tanh ' +
    'tg th varinjlim varliminf varlimsup varprojlim mathop operatorname operatornamewithlimits',
);

const TEXT_ZERO_COMMANDS = toSet(
  'AA AE O OE aa ae i j o oe ss textasciicircum textasciitilde textbackslash textbar ' +
    'textbardbl textbraceleft textbraceright textcopyright textdagger textdaggerdbl textdegree ' +
    'textdollar textellipsis textemdash textendash textgreater textless textquotedblleft ' +
    'textquotedblright textquoteleft textquoteright textregistered textsterling textunderscore ' +
    'quad qquad enspace enskip thinspace medspace thickspace space relax nobreakspace ' +
    'normalsize tiny scriptsize footnotesize small large Large LARGE huge Huge ' +
    'rm bf it sf tt em',
);

const TEXT_ONE_COMMANDS = toSet('H c r sout textcircled u v');

const DELIMITER_CHARS = new Set(['.', '(', ')', '[', ']', '/', '|', '<', '>']);
const DELIMITER_COMMANDS = toSet(
  'lbrace rbrace lbrack rbrack lfloor rfloor lceil rceil langle rangle lvert rvert lVert rVert ' +
    'vert Vert backslash uparrow downarrow updownarrow Uparrow Downarrow Updownarrow lgroup ' +
    'rgroup lmoustache rmoustache ulcorner urcorner llcorner lrcorner lt gt lBrace rBrace ' +
    'llbracket rrbracket lparen rparen lang rang',
);

const CONTROL_SYMBOL_SET = new Set([
  ' ',
  '!',
  '"',
  '#',
  '$',
  '%',
  '&',
  "'",
  ',',
  '-',
  '.',
  '/',
  ':',
  ';',
  '<',
  '=',
  '>',
  '^',
  '_',
  '`',
  '{',
  '|',
  '}',
  '~',
  '\n',
  '\r',
  '\t',
]);

type TexEnvironmentExtraArgs = 'none' | 'colspec' | 'int' | 'optAlign';

type TexSequenceTerminator =
  | 'eof'
  | 'brace'
  | 'bracket'
  | 'right'
  | 'end'
  | 'endgroup'
  | 'egroup'
  | 'dollar'
  | 'pandocInline';

interface ParseSequenceParams {
  terminator: TexSequenceTerminator;

  textMode: boolean;

  macroArity: number;

  expectedEnv?: string;
}

interface EnvSpec {
  allowAmp: boolean;

  displayOnly: boolean;

  extraArgs: TexEnvironmentExtraArgs;
}

const ENVIRONMENTS: Record<string, EnvSpec> = {
  array: { allowAmp: true, displayOnly: false, extraArgs: 'colspec' },
  darray: { allowAmp: true, displayOnly: false, extraArgs: 'colspec' },
  subarray: { allowAmp: false, displayOnly: false, extraArgs: 'colspec' },
  matrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  pmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  bmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  Bmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  vmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  Vmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  'matrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  'pmatrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  'bmatrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  'Bmatrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  'vmatrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  'Vmatrix*': { allowAmp: true, displayOnly: false, extraArgs: 'optAlign' },
  smallmatrix: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  cases: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  dcases: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  rcases: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  drcases: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  aligned: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  split: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  gathered: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  CD: { allowAmp: true, displayOnly: false, extraArgs: 'none' },
  align: { allowAmp: true, displayOnly: true, extraArgs: 'none' },
  'align*': { allowAmp: true, displayOnly: true, extraArgs: 'none' },
  gather: { allowAmp: true, displayOnly: true, extraArgs: 'none' },
  'gather*': { allowAmp: true, displayOnly: true, extraArgs: 'none' },
  equation: { allowAmp: false, displayOnly: true, extraArgs: 'none' },
  'equation*': { allowAmp: false, displayOnly: true, extraArgs: 'none' },
  alignedat: { allowAmp: true, displayOnly: false, extraArgs: 'int' },
  alignat: { allowAmp: true, displayOnly: true, extraArgs: 'int' },
  'alignat*': { allowAmp: true, displayOnly: true, extraArgs: 'int' },
};

const DIMENSION_PATTERN =
  /^[+-]?(?:\d+\.?\d*|\.\d+)\s*(?:pt|pc|in|bp|cm|mm|dd|cc|nd|nc|sp|px|ex|em|mu)$/;

const COLOR_PATTERN = /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})|[a-zA-Z]+)$/;

const isAsciiLetter = (code: number): boolean => {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
};

const isWhitespace = (ch: string): boolean => {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
};

/**
 * Check whether a non-ASCII code point is accepted by KaTeX math mode under strict: true.
 * CJK and other non-math text scripts throw `unicodeTextInMathMode` in strict mode.
 */
const isAllowedMathNonAscii = (code: number): boolean => {
  // Latin-1 math symbols (± × ÷ · ¬ ° µ), Greek/Coptic, General Punctuation, Arrows, Math Operators, Letterlike, Misc Math
  return (
    (code >= 0x00a0 && code <= 0x00ff) ||
    (code >= 0x0370 && code <= 0x03ff) ||
    (code >= 0x2000 && code <= 0x23ff) ||
    (code >= 0x25a0 && code <= 0x27ff) ||
    (code >= 0x2900 && code <= 0x2bff) ||
    (code >= 0x1d400 && code <= 0x1d7ff)
  );
};

interface GroupState {
  hasInfix: boolean;

  hasSup: boolean;

  hasSub: boolean;

  lastLimitable: boolean;
}

const resetGroupFlags = (group: GroupState): void => {
  group.hasSup = false;

  group.hasSub = false;

  group.lastLimitable = false;
};

/**
 * Lightweight zero-dependency TeX syntax validator for streaming repair.
 * Guarantees accepted prefixes are syntactically well-formed without pulling KaTeX into core bundles.
 */
export class TexValidator {
  private pos = 0;

  private readonly len: number;

  private readonly macros = new Map<string, number>();

  private readonly envStack: EnvSpec[] = [];

  private depth = 0;

  private readonly maxDepth = 128;

  constructor(
    private readonly source: string,
    private readonly displayMode: boolean,
  ) {
    this.len = source.length;
  }

  validate(): boolean {
    if (!this.parseSequence({ terminator: 'eof', textMode: false, macroArity: 0 })) {
      return false;
    }

    return this.pos === this.len && this.envStack.length === 0;
  }

  private skipSpaceAndComments(allowTrailingComment = false): boolean {
    while (this.pos < this.len) {
      const ch = this.source[this.pos]!;

      if (isWhitespace(ch)) {
        this.pos += 1;

        continue;
      }

      if (ch === '%') {
        const nl = this.source.indexOf('\n', this.pos + 1);

        if (nl === -1) {
          if (!allowTrailingComment) {
            return false;
          }

          this.pos = this.len;

          return true;
        }

        this.pos = nl + 1;

        continue;
      }

      break;
    }

    return true;
  }

  private readControlSequence(): string | null {
    // Assumes this.source[this.pos] === '\\'
    this.pos += 1;

    if (this.pos >= this.len) {
      return null;
    }

    const firstCode = this.source.charCodeAt(this.pos);

    if (isAsciiLetter(firstCode) || firstCode === 64) {
      const start = this.pos;

      this.pos += 1;

      while (this.pos < this.len) {
        const code = this.source.charCodeAt(this.pos);

        if (isAsciiLetter(code) || code === 64) {
          this.pos += 1;
        } else {
          break;
        }
      }

      return this.source.slice(start, this.pos);
    }

    const sym = this.source[this.pos]!;

    this.pos += 1;

    return sym;
  }

  private consumeOptionalStar(): boolean {
    if (this.pos < this.len && this.source[this.pos] === '*') {
      this.pos += 1;

      return true;
    }

    return false;
  }

  private readRawBraced(allowNested = false): string | null {
    if (!this.skipSpaceAndComments()) {
      return null;
    }

    if (this.pos >= this.len || this.source[this.pos] !== '{') {
      return null;
    }

    this.pos += 1;

    const start = this.pos;

    let level = 1;

    while (this.pos < this.len && level > 0) {
      const ch = this.source[this.pos]!;

      if (ch === '\\') {
        this.pos = Math.min(this.pos + 2, this.len);

        continue;
      }

      if (ch === '{') {
        if (!allowNested) {
          return null;
        }

        level += 1;
      } else if (ch === '}') {
        level -= 1;

        if (level === 0) {
          const content = this.source.slice(start, this.pos);

          this.pos += 1;

          return content;
        }
      }

      this.pos += 1;
    }

    return null;
  }

  private readOptionalBracketRaw(): string | null | undefined {
    const saved = this.pos;

    if (!this.skipSpaceAndComments()) {
      return null;
    }

    if (this.pos >= this.len || this.source[this.pos] !== '[') {
      this.pos = saved;

      return undefined;
    }

    this.pos += 1;

    const start = this.pos;

    let braceLevel = 0;

    while (this.pos < this.len) {
      const ch = this.source[this.pos]!;

      if (ch === '\\') {
        this.pos = Math.min(this.pos + 2, this.len);

        continue;
      }

      if (ch === '{') {
        braceLevel += 1;
      } else if (ch === '}') {
        if (braceLevel === 0) {
          return null;
        }

        braceLevel -= 1;
      } else if (ch === ']' && braceLevel === 0) {
        const content = this.source.slice(start, this.pos);

        this.pos += 1;

        return content;
      }

      this.pos += 1;
    }

    return null;
  }

  private parseOptionalBracketMath(macroArity: number): boolean {
    const saved = this.pos;

    if (!this.skipSpaceAndComments()) {
      return false;
    }

    if (this.pos >= this.len || this.source[this.pos] !== '[') {
      this.pos = saved;

      return true;
    }

    this.pos += 1;

    return this.parseSequence({ terminator: 'bracket', textMode: false, macroArity });
  }

  private parseDelimiter(): boolean {
    if (!this.skipSpaceAndComments()) {
      return false;
    }

    if (this.pos >= this.len) {
      return false;
    }

    const ch = this.source[this.pos]!;

    if (DELIMITER_CHARS.has(ch)) {
      this.pos += 1;

      return true;
    }

    if (ch === '\\') {
      const cmd = this.readControlSequence();

      if (cmd === null) {
        return false;
      }

      return cmd === '{' || cmd === '}' || cmd === '|' || DELIMITER_COMMANDS.has(cmd);
    }

    return false;
  }

  private parseDimension(braced: boolean): boolean {
    if (!this.skipSpaceAndComments()) {
      return false;
    }

    if (braced || this.source[this.pos] === '{') {
      const raw = this.readRawBraced(false);

      return raw !== null && DIMENSION_PATTERN.test(raw.trim());
    }

    const start = this.pos;

    while (this.pos < this.len && !isWhitespace(this.source[this.pos]!)) {
      const ch = this.source[this.pos]!;

      if (ch === '{' || ch === '}' || ch === '\\' || ch === '^' || ch === '_' || ch === '&') {
        break;
      }

      this.pos += 1;
    }

    return DIMENSION_PATTERN.test(this.source.slice(start, this.pos).trim());
  }

  private parseColorArg(): boolean {
    const raw = this.readRawBraced(false);

    return raw !== null && COLOR_PATTERN.test(raw.trim());
  }

  private parseArg(textMode: boolean, macroArity: number): boolean {
    if (!this.skipSpaceAndComments()) {
      return false;
    }

    if (this.pos >= this.len) {
      return false;
    }

    const ch = this.source[this.pos]!;

    if (ch === '{') {
      this.pos += 1;

      return this.parseSequence({ terminator: 'brace', textMode, macroArity });
    }

    if (ch === '}' || ch === '&' || ch === '^' || ch === '_') {
      return false;
    }

    if (ch === '#') {
      if (macroArity <= 0 || this.pos + 1 >= this.len) {
        return false;
      }

      const next = this.source.charCodeAt(this.pos + 1);

      if (next === 35 || (next >= 49 && next <= 48 + macroArity)) {
        this.pos += 2;

        return true;
      }

      return false;
    }

    if (textMode) {
      if (ch === '\\') {
        const cmd = this.readControlSequence();

        if (cmd === null) {
          return false;
        }

        return this.handleTextCommand(cmd, macroArity);
      }

      if (ch === '$') {
        return false;
      }

      this.pos += 1;

      return true;
    }

    if (ch === '\\') {
      const cmd = this.readControlSequence();

      if (cmd === null) {
        return false;
      }

      const dummy: GroupState = {
        hasInfix: false,
        hasSup: false,
        hasSub: false,
        lastLimitable: false,
      };

      return this.handleMathCommand(cmd, dummy, macroArity);
    }

    const code = this.source.codePointAt(this.pos)!;

    if (code >= 0x80 && !isAllowedMathNonAscii(code)) {
      return false;
    }

    this.pos += code > 0xffff ? 2 : 1;

    return true;
  }

  private parseMacroDefinition(isNewcommand: boolean): boolean {
    if (isNewcommand) {
      this.consumeOptionalStar();
    }

    if (!this.skipSpaceAndComments()) {
      return false;
    }

    let macroName: string | null = null;

    if (this.source[this.pos] === '{') {
      const raw = this.readRawBraced(false);

      if (!raw || !raw.startsWith('\\') || raw.length < 2) {
        return false;
      }

      macroName = raw.slice(1).trim();
    } else if (this.source[this.pos] === '\\') {
      macroName = this.readControlSequence();
    }

    if (!macroName) {
      return false;
    }

    let arity = 0;

    if (isNewcommand) {
      const optArity = this.readOptionalBracketRaw();

      if (optArity === null) {
        return false;
      }

      if (!isUndefined(optArity)) {
        const trimmed = optArity.trim();

        if (!/^[0-9]$/.test(trimmed)) {
          return false;
        }

        arity = Number(trimmed);
      }

      if (arity > 0) {
        const optDefault = this.readOptionalBracketRaw();

        if (optDefault === null) {
          return false;
        }
      }
    } else {
      // \def\foo#1#2{...}
      while (this.pos < this.len && this.source[this.pos] !== '{') {
        if (this.source[this.pos] === '#') {
          const digit = this.source.charCodeAt(this.pos + 1);

          if (digit >= 49 && digit <= 57 && digit - 48 === arity + 1) {
            arity += 1;

            this.pos += 2;

            continue;
          }

          return false;
        }

        if (this.source[this.pos] === '}') {
          return false;
        }

        this.pos += 1;
      }
    }

    if (!this.skipSpaceAndComments()) {
      return false;
    }

    if (this.pos >= this.len || this.source[this.pos] !== '{') {
      return false;
    }

    this.pos += 1;

    if (!this.parseSequence({ terminator: 'brace', textMode: false, macroArity: arity })) {
      return false;
    }

    this.macros.set(macroName, arity);

    return true;
  }

  private handleTextCommand(cmd: string, macroArity: number): boolean {
    if (cmd === '\\') {
      this.consumeOptionalStar();

      const dim = this.readOptionalBracketRaw();

      return isUndefined(dim) || (dim !== null && DIMENSION_PATTERN.test(dim.trim()));
    }

    if (cmd.length === 1) {
      if (cmd === '(') {
        return this.parseSequence({ terminator: 'pandocInline', textMode: false, macroArity });
      }

      if (cmd === '[' || cmd === ']' || cmd === ')') {
        return false;
      }

      return CONTROL_SYMBOL_SET.has(cmd);
    }

    if (TEXT_ZERO_COMMANDS.has(cmd) || ZERO_ARG_COMMANDS.has(cmd)) {
      return true;
    }

    if (TEXT_ONE_COMMANDS.has(cmd) || ONE_ARG_TEXT_COMMANDS.has(cmd)) {
      return this.parseArg(true, macroArity);
    }

    if (COLOR_COMMANDS.has(cmd)) {
      return this.parseColorArg();
    }

    if (COLOR_TEXT_COMMANDS.has(cmd)) {
      return this.parseColorArg() && this.parseArg(true, macroArity);
    }

    if (cmd === 'fcolorbox') {
      return this.parseColorArg() && this.parseColorArg() && this.parseArg(true, macroArity);
    }

    if (DIMENSION_COMMANDS.has(cmd)) {
      if (cmd === 'hspace') {
        this.consumeOptionalStar();
      }

      return this.parseDimension(cmd === 'hspace');
    }

    const userArity = this.macros.get(cmd);

    if (!isUndefined(userArity)) {
      for (let i = 0; i < userArity; i += 1) {
        if (!this.parseArg(true, macroArity)) {
          return false;
        }
      }

      return true;
    }

    return false;
  }

  private handleMathCommand(cmd: string, group: GroupState, macroArity: number): boolean {
    // Line break \\ with optional * and optional [dim]
    if (cmd === '\\') {
      this.consumeOptionalStar();

      const dim = this.readOptionalBracketRaw();

      resetGroupFlags(group);

      return isUndefined(dim) || (dim !== null && DIMENSION_PATTERN.test(dim.trim()));
    }

    if (cmd.length === 1) {
      resetGroupFlags(group);

      return CONTROL_SYMBOL_SET.has(cmd);
    }

    // \left ... \right
    if (cmd === 'left') {
      if (!this.parseDelimiter()) {
        return false;
      }

      if (!this.parseSequence({ terminator: 'right', textMode: false, macroArity })) {
        return false;
      }

      resetGroupFlags(group);

      return true;
    }

    if (cmd === 'middle') {
      resetGroupFlags(group);

      return this.parseDelimiter();
    }

    if (cmd === 'begingroup' || cmd === 'bgroup') {
      const ok = this.parseSequence({
        terminator: cmd === 'begingroup' ? 'endgroup' : 'egroup',
        textMode: false,
        macroArity,
      });

      resetGroupFlags(group);

      return ok;
    }

    if (cmd === 'begin') {
      const envName = this.readRawBraced(false);

      if (!envName || !has(ENVIRONMENTS, envName)) {
        return false;
      }

      const spec = ENVIRONMENTS[envName]!;

      if (spec.displayOnly && !this.displayMode) {
        return false;
      }

      if (spec.extraArgs === 'colspec') {
        const colspec = this.readRawBraced(false);

        if (!colspec || !/^[lcr|:\s]+$/.test(colspec)) {
          return false;
        }
      } else if (spec.extraArgs === 'int') {
        const count = this.readRawBraced(false);

        if (!count || !/^\s*\d+\s*$/.test(count)) {
          return false;
        }
      } else if (spec.extraArgs === 'optAlign') {
        const align = this.readOptionalBracketRaw();

        if (align === null) {
          return false;
        }

        if (!isUndefined(align) && !/^[lcr]$/.test(align.trim())) {
          return false;
        }
      }

      this.envStack.push(spec);

      const ok = this.parseSequence({
        terminator: 'end',
        textMode: false,
        macroArity,
        expectedEnv: envName,
      });

      this.envStack.pop();

      resetGroupFlags(group);

      return ok;
    }

    if (cmd === 'right' || cmd === 'end' || cmd === 'endgroup' || cmd === 'egroup') {
      return false;
    }

    if (cmd === 'limits' || cmd === 'nolimits') {
      return group.lastLimitable;
    }

    if (cmd === 'hline' || cmd === 'hdashline' || cmd === 'cr') {
      resetGroupFlags(group);

      return cmd === 'cr' || this.envStack.length > 0;
    }

    if (cmd === 'newcommand' || cmd === 'renewcommand' || cmd === 'providecommand') {
      resetGroupFlags(group);

      return this.parseMacroDefinition(true);
    }

    if (cmd === 'def' || cmd === 'gdef' || cmd === 'edef' || cmd === 'xdef') {
      resetGroupFlags(group);

      return this.parseMacroDefinition(false);
    }

    if (cmd === 'global' || cmd === 'long') {
      return true;
    }

    if (cmd === 'let' || cmd === 'futurelet') {
      if (!this.skipSpaceAndComments() || this.source[this.pos] !== '\\') {
        return false;
      }

      const name = this.readControlSequence();

      if (!name || !this.skipSpaceAndComments()) {
        return false;
      }

      if (this.source[this.pos] === '=') {
        this.pos += 1;

        if (!this.skipSpaceAndComments()) {
          return false;
        }
      }

      if (this.pos >= this.len) {
        return false;
      }

      if (this.source[this.pos] === '\\') {
        const rhs = this.readControlSequence();

        if (!rhs) {
          return false;
        }

        const arity = this.macros.get(rhs) ?? (ONE_ARG_MATH_COMMANDS.has(rhs) ? 1 : 0);

        this.macros.set(name, arity);
      } else {
        this.pos += 1;

        this.macros.set(name, 0);
      }

      return true;
    }

    if (cmd === 'verb') {
      this.consumeOptionalStar();

      if (this.pos >= this.len) {
        return false;
      }

      const delim = this.source[this.pos]!;

      this.pos += 1;

      const end = this.source.indexOf(delim, this.pos);

      if (end === -1) {
        return false;
      }

      this.pos = end + 1;

      resetGroupFlags(group);

      return true;
    }

    if (INFIX_COMMANDS.has(cmd)) {
      if (group.hasInfix) {
        return false;
      }

      group.hasInfix = true;

      resetGroupFlags(group);

      return true;
    }

    if (cmd === 'above') {
      if (group.hasInfix || !this.parseDimension(false)) {
        return false;
      }

      group.hasInfix = true;

      resetGroupFlags(group);

      return true;
    }

    // Reset sub/sup state for ordinary command atoms
    resetGroupFlags(group);

    group.lastLimitable = LIMITABLE_COMMANDS.has(cmd);

    const userArity = this.macros.get(cmd);

    if (!isUndefined(userArity)) {
      for (let i = 0; i < userArity; i += 1) {
        if (!this.parseArg(false, macroArity)) {
          return false;
        }
      }

      return true;
    }

    if (ZERO_ARG_COMMANDS.has(cmd)) {
      return true;
    }

    if (DELIM_SIZERS.has(cmd)) {
      return this.parseDelimiter();
    }

    if (COLOR_COMMANDS.has(cmd)) {
      return this.parseColorArg();
    }

    if (COLOR_TEXT_COMMANDS.has(cmd)) {
      return this.parseColorArg() && this.parseArg(cmd === 'colorbox', macroArity);
    }

    if (cmd === 'fcolorbox') {
      return this.parseColorArg() && this.parseColorArg() && this.parseArg(true, macroArity);
    }

    if (DIMENSION_COMMANDS.has(cmd)) {
      if (cmd === 'hspace') {
        this.consumeOptionalStar();
      }

      return this.parseDimension(cmd === 'hspace');
    }

    if (cmd === 'raisebox') {
      return this.parseDimension(true) && this.parseArg(true, macroArity);
    }

    if (cmd === 'rule') {
      const opt = this.readOptionalBracketRaw();

      if (opt === null || (!isUndefined(opt) && !DIMENSION_PATTERN.test(opt.trim()))) {
        return false;
      }

      return this.parseDimension(true) && this.parseDimension(true);
    }

    if (cmd === 'genfrac') {
      return (
        this.parseDelimiter() &&
        this.parseDelimiter() &&
        this.parseDimension(true) &&
        this.parseArg(false, macroArity) &&
        this.parseArg(false, macroArity) &&
        this.parseArg(false, macroArity)
      );
    }

    if (cmd === 'mathchoice') {
      return (
        this.parseArg(false, macroArity) &&
        this.parseArg(false, macroArity) &&
        this.parseArg(false, macroArity) &&
        this.parseArg(false, macroArity)
      );
    }

    if (cmd === 'href' || cmd === 'url') {
      // KaTeX trust: false rejects \href and \url
      return false;
    }

    if (ONE_ARG_OPT_MATH_COMMANDS.has(cmd)) {
      return this.parseOptionalBracketMath(macroArity) && this.parseArg(false, macroArity);
    }

    if (ONE_ARG_TEXT_COMMANDS.has(cmd)) {
      if (cmd === 'tag') {
        if (!this.displayMode) {
          return false;
        }

        this.consumeOptionalStar();
      }

      return this.parseArg(true, macroArity);
    }

    if (ONE_ARG_MATH_COMMANDS.has(cmd)) {
      if (cmd === 'operatorname') {
        this.consumeOptionalStar();
      }

      return this.parseArg(false, macroArity);
    }

    if (TWO_ARG_MATH_COMMANDS.has(cmd)) {
      return this.parseArg(false, macroArity) && this.parseArg(false, macroArity);
    }

    return false;
  }

  private parseSequence({
    terminator,
    textMode,
    macroArity,
    expectedEnv,
  }: ParseSequenceParams): boolean {
    if (++this.depth > this.maxDepth) {
      return false;
    }

    const group: GroupState = {
      hasInfix: false,
      hasSup: false,
      hasSub: false,
      lastLimitable: false,
    };

    try {
      while (this.pos < this.len) {
        const ch = this.source[this.pos]!;

        if (isWhitespace(ch)) {
          this.pos += 1;

          continue;
        }

        if (ch === '%') {
          const nl = this.source.indexOf('\n', this.pos + 1);

          if (nl === -1) {
            return false;
          }

          this.pos = nl + 1;

          continue;
        }

        if (ch === '}') {
          if (terminator === 'brace') {
            this.pos += 1;

            return true;
          }

          return false;
        }

        if (ch === ']' && terminator === 'bracket') {
          this.pos += 1;

          return true;
        }

        if (ch === '$') {
          if (terminator === 'dollar') {
            this.pos += 1;

            return true;
          }

          if (textMode) {
            this.pos += 1;

            if (!this.parseSequence({ terminator: 'dollar', textMode: false, macroArity })) {
              return false;
            }

            continue;
          }

          return false;
        }

        if (ch === '{') {
          this.pos += 1;

          if (!this.parseSequence({ terminator: 'brace', textMode, macroArity })) {
            return false;
          }

          resetGroupFlags(group);

          continue;
        }

        if (ch === '#') {
          if (macroArity <= 0 || this.pos + 1 >= this.len) {
            return false;
          }

          const next = this.source.charCodeAt(this.pos + 1);

          if (next === 35 || (next >= 49 && next <= 48 + macroArity)) {
            this.pos += 2;

            resetGroupFlags(group);

            continue;
          }

          return false;
        }

        if (textMode) {
          if (ch === '\\') {
            const cmd = this.readControlSequence();

            if (cmd === null || !this.handleTextCommand(cmd, macroArity)) {
              return false;
            }

            continue;
          }

          if (ch === '^' || ch === '_' || ch === '&') {
            return false;
          }

          this.pos += 1;

          continue;
        }

        // Math mode
        if (ch === '&') {
          const env = last(this.envStack);

          if (!env || !env.allowAmp) {
            return false;
          }

          this.pos += 1;

          resetGroupFlags(group);

          group.hasInfix = false;

          continue;
        }

        if (ch === '^' || ch === '_') {
          if (ch === '^') {
            if (group.hasSup) {
              return false;
            }

            group.hasSup = true;
          } else {
            if (group.hasSub) {
              return false;
            }

            group.hasSub = true;
          }

          this.pos += 1;

          if (!this.parseArg(false, macroArity)) {
            return false;
          }

          continue;
        }

        if (ch === "'") {
          // Primes count as superscripts in TeX
          if (group.hasSup) {
            return false;
          }

          while (this.pos < this.len && this.source[this.pos] === "'") {
            this.pos += 1;
          }

          group.hasSup = true;

          continue;
        }

        if (ch === '\\') {
          const cmd = this.readControlSequence();

          if (cmd === null) {
            return false;
          }

          if (cmd === ')' && terminator === 'pandocInline') {
            return true;
          }

          if (cmd === 'right') {
            if (terminator !== 'right') {
              return false;
            }

            return this.parseDelimiter();
          }

          if (cmd === 'end') {
            if (terminator !== 'end') {
              return false;
            }

            const closedEnv = this.readRawBraced(false);

            return closedEnv === expectedEnv;
          }

          if (cmd === 'endgroup') {
            return terminator === 'endgroup';
          }

          if (cmd === 'egroup') {
            return terminator === 'egroup';
          }

          if (cmd === 'middle' && terminator !== 'right') {
            return false;
          }

          if (!this.handleMathCommand(cmd, group, macroArity)) {
            return false;
          }

          continue;
        }

        // Ordinary math character
        const code = this.source.codePointAt(this.pos)!;

        if (code >= 0x80 && !isAllowedMathNonAscii(code)) {
          return false;
        }

        this.pos += code > 0xffff ? 2 : 1;

        resetGroupFlags(group);
      }

      return terminator === 'eof';
    } finally {
      this.depth -= 1;
    }
  }
}
