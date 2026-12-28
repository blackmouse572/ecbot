import { markdownToPlainText } from 'src/modules/notification/utils/markdown-to-plain-text.util';

describe('markdownToPlainText', () => {
    it('keeps underscores inside inline code', () => {
        expect(
            markdownToPlainText('Raise `token_limit_daily` to _more_.')
        ).toBe('Raise token_limit_daily to more.');
    });

    it('keeps underscores inside a word', () => {
        expect(markdownToPlainText('See snake_case_name and **bold**')).toBe(
            'See snake_case_name and bold'
        );
    });
});
