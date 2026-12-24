import { ENUM_HELPER_AVATAR_COLOR } from 'src/common/helper/enums/helper.enum';

/**
 * DiceBear `backgroundColor` for each avatar colour: the light tag colours
 * from DESIGN.md, and a light grey. The app shows the same hex in its palette.
 */
export const HELPER_AVATAR_BACKGROUNDS: Record<
    ENUM_HELPER_AVATAR_COLOR,
    string
> = {
    [ENUM_HELPER_AVATAR_COLOR.GREY]: 'e4e4e7',
    [ENUM_HELPER_AVATAR_COLOR.BLUE]: 'dbeafe',
    [ENUM_HELPER_AVATAR_COLOR.RED]: 'ffe4e6',
    [ENUM_HELPER_AVATAR_COLOR.ORANGE]: 'ffedd5',
    [ENUM_HELPER_AVATAR_COLOR.GREEN]: 'd1fae5',
    [ENUM_HELPER_AVATAR_COLOR.CYAN]: 'cffafe',
    [ENUM_HELPER_AVATAR_COLOR.PURPLE]: 'ede9fe',
    [ENUM_HELPER_AVATAR_COLOR.YELLOW]: 'fef9c3',
    [ENUM_HELPER_AVATAR_COLOR.PINK]: 'fce7f3',
};
