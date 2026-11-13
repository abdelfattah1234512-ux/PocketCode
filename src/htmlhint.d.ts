declare module 'htmlhint' {
  export interface Hint {
    type: string;
    message: string;
    raw: string;
    evidence: string;
    line: number;
    col: number;
    rule: {
      id: string;
      description: string;
      link: string;
    };
  }
  export const HTMLHint: {
    verify(html: string, ruleset?: Record<string, unknown>): Hint[];
  };
  const _default: {
    HTMLHint?: typeof HTMLHint;
    verify?: typeof HTMLHint.verify;
  };
  export default _default;
}
