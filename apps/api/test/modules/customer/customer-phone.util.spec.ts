import { phoneInMessage } from '@app/modules/customer/utils/customer-phone.util';

describe('phoneInMessage', () => {
    it.each([
        ['sđt em 0901234567 nha', '0901234567'],
        ['0901 234 567', '0901234567'],
        ['gọi 090.123.4567 giúp chị', '0901234567'],
        ['090-123-4567', '0901234567'],
        ['+84 901 234 567', '0901234567'],
        ['84901234567', '0901234567'],
        ['+84 28 3823 4567', '02838234567'],
        ['máy bàn 028 3823 4567', '02838234567'],
    ])('reads %p as %p', (text, phone) => {
        expect(phoneInMessage(text)).toBe(phone);
    });

    it.each([
        ['no number', 'ok chị lấy 2 hộp'],
        ['a price', 'giá 350.000 đúng không em'],
        ['an order code', 'mã đơn DH-261211-AB12'],
        ['a number missing its leading 0', '901234567'],
        ['a piece of a longer number', 'stk 1090123456789'],
        ['a foreign number', '+1 415 555 0123'],
        ['a mobile with a wrong prefix', '0101234567'],
        ['two different numbers', 'em 0901234567, bạn em 0912345678'],
        ['empty text', ''],
        ['no text', undefined],
    ])('finds none in %s', (_label, text) => {
        expect(phoneInMessage(text)).toBeNull();
    });

    it('reads the same number written twice as one', () => {
        expect(phoneInMessage('0901234567 nhé, 0901 234 567')).toBe(
            '0901234567'
        );
    });

    it('reads the same number with 0 and with +84 as one', () => {
        expect(phoneInMessage('0901234567 nhé, +84 901 234 567')).toBe(
            '0901234567'
        );
    });
});
