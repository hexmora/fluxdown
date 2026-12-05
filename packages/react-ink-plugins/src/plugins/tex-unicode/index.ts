import { pluginExtends } from '../../base';
import { TexPlugin } from '../tex';
import { TexUnicodeSlotPlugin } from './slot';

export * from './slot';

export const TexUnicodePlugin = /*#__PURE__*/ pluginExtends(TexPlugin, {
  slots: [TexUnicodeSlotPlugin],
});
