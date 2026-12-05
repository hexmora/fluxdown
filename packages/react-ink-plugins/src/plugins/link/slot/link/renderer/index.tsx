import type { LinkProps } from '../../../../../base';

import { getTextContent, InheritedText, useTheme } from '../../../../../base';

export const LinkRenderer = ({ children, current, href }: LinkProps) => {
  const { tokens } = useTheme();

  const label = getTextContent(current).trim();

  const showHref = Boolean(href) && label !== href.trim();

  return (
    <InheritedText>
      <InheritedText color={tokens.colors.accent} underline>
        {children}
      </InheritedText>
      {showHref ? (
        <InheritedText color={tokens.colors.fgMuted} dimColor>
          {` (${href})`}
        </InheritedText>
      ) : null}
    </InheritedText>
  );
};
