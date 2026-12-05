import { createContext, useContext } from 'react';

import type { InheritedTextStyle } from './type';

const TextStyleContext = /*#__PURE__*/ createContext<InheritedTextStyle>({});

export const TextStyleProvider = TextStyleContext.Provider;

export const useTextStyle = (): InheritedTextStyle => {
  return useContext(TextStyleContext);
};
