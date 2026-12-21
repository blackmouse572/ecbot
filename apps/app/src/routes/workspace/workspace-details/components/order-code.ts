/** 1 to 8 letters or digits, as the API takes a code prefix. */
export const ORDER_CODE_PREFIX = /^[A-Za-z0-9]{1,8}$/;

/** The next code with another prefix: the counter stays when the prefix changes. */
export const codeWith = (prefix: string, nextCode: string) =>
  `${prefix.toUpperCase()}-${nextCode.slice(nextCode.lastIndexOf("-") + 1)}`;
