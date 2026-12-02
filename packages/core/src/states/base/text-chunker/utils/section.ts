import type { IRawPatchItem } from '@fluxdown/types';

import { isEmpty, isEqual } from '@fluxdown/utils';

import type { IBlockSection } from '../type';

import { chunkPatchesByTexts } from './patches';

interface ReuseSectionParams {
  text: string;

  patches: IRawPatchItem[] | undefined;

  previous: IBlockSection | undefined;
}

const isPatchesEqual = (left: IRawPatchItem[], right: IRawPatchItem[] | undefined): boolean => {
  if (!right) {
    return isEmpty(left);
  }

  return isEqual(left, right);
};

export const isSectionEqual = (section: IBlockSection, other: IBlockSection): boolean => {
  return (
    section === other || (section.text === other.text && isEqual(section.patches, other.patches))
  );
};

const reuseSection = ({ text, patches, previous }: ReuseSectionParams): IBlockSection => {
  if (previous && previous.text === text && isPatchesEqual(previous.patches, patches)) {
    return previous;
  }

  return { text, patches: patches ?? [] };
};

export const mapBlockSections = (
  [currentTexts, currentPatches]: [string[], IRawPatchItem[]],
  previous: [[string[], IRawPatchItem[]], IBlockSection[]] | null,
): IBlockSection[] => {
  const previousSections = previous?.[1];

  const patchGroups = isEmpty(currentPatches)
    ? null
    : chunkPatchesByTexts(currentPatches, currentTexts);

  const nextSections = currentTexts.map((text, index) =>
    reuseSection({
      text,
      patches: patchGroups?.[index],
      previous: previousSections?.[index],
    }),
  );

  if (
    previousSections &&
    previousSections.length === nextSections.length &&
    nextSections.every((section, index) => section === previousSections[index])
  ) {
    return previousSections;
  }

  return nextSections;
};
