import { NotFoundException } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { CustomerService } from '../../../src/modules/customer/services/customer.service';

describe('CustomerService', () => {
    let service: CustomerService;

    const mockCustomerRepository = {
        findOneById: jest.fn(),
        findByWorkspace: jest.fn(),
        create: jest.fn(),
        updateEntity: jest.fn(),
        updateRaw: jest.fn(),
    };

    const mockContactPointRepository = {
        findByWorkspacePlatformSender: jest.fn(),
        create: jest.fn(),
        updateEntity: jest.fn(),
        findByCustomer: jest.fn(),
        createWithCustomer: jest.fn(),
    };

    beforeEach(() => {
        jest.clearAllMocks();
        service = new CustomerService(
            mockCustomerRepository as any,
            mockContactPointRepository as any,
            { get: jest.fn() } as any
        );
    });

    describe('summarizeConversations', () => {
        it('maps the repository rows by customer id', async () => {
            const summarize = jest.fn().mockResolvedValue([
                {
                    customerId: 'cust-1',
                    conversationCount: 3,
                    channels: ['FACEBOOK_PAGE', 'ZALO_PAGE'],
                },
            ]);
            service = new CustomerService(
                mockCustomerRepository as any,
                mockContactPointRepository as any,
                {
                    get: jest.fn().mockReturnValue({
                        summarizeByCustomerIds: summarize,
                    }),
                } as any
            );

            const result = await service.summarizeConversations(
                ['cust-1', 'cust-2'],
                'ws-1'
            );

            expect(summarize).toHaveBeenCalledWith(
                ['cust-1', 'cust-2'],
                'ws-1'
            );
            expect(result.get('cust-1')).toEqual({
                conversationCount: 3,
                channels: ['FACEBOOK_PAGE', 'ZALO_PAGE'],
            });
            expect(result.has('cust-2')).toBe(false);
        });

        it('skips the lookup for an empty page', async () => {
            const result = await service.summarizeConversations([], 'ws-1');

            expect(result.size).toBe(0);
        });
    });

    describe('mapList', () => {
        it('adds the summary, and zero conversations for a customer without one', () => {
            const rows = service.mapList(
                [{ id: 'cust-1' }, { id: 'cust-2' }] as any,
                new Map([
                    [
                        'cust-1',
                        {
                            conversationCount: 2,
                            channels: ['ZALO_PAGE'],
                            lastMessageAt: new Date('2026-12-07T06:00:00Z'),
                        },
                    ],
                ])
            );

            expect(rows[0]).toMatchObject({
                conversationCount: 2,
                channels: ['ZALO_PAGE'],
                lastMessageAt: new Date('2026-12-07T06:00:00Z'),
            });
            expect(rows[1]).toMatchObject({
                conversationCount: 0,
                channels: [],
                lastMessageAt: null,
            });
        });

        it('adds the tag ids, and none for a customer without tags', () => {
            const rows = service.mapList(
                [{ id: 'cust-1' }, { id: 'cust-2' }] as any,
                undefined,
                undefined,
                new Map([['cust-1', ['tag-vip', 'tag-call']]])
            );

            expect(rows[0].tagIds).toEqual(['tag-vip', 'tag-call']);
            expect(rows[1].tagIds).toEqual([]);
        });
    });

    describe('resolveContactPoint', () => {
        const params = {
            workspaceId: 'workspace-1',
            platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            externalSenderId: 'sender-fb-1',
        };

        it('creates a fresh Customer + ContactPoint on first sight of a (workspace, platform, sender) tuple', async () => {
            mockContactPointRepository.findByWorkspacePlatformSender.mockResolvedValue(
                null
            );
            mockCustomerRepository.create.mockResolvedValue({ id: 'cust-1' });
            mockContactPointRepository.create.mockResolvedValue({
                id: 'cp-1',
                customer: { id: 'cust-1' },
            });

            const result = await service.resolveContactPoint(params);

            expect(mockCustomerRepository.create).toHaveBeenCalledTimes(1);
            expect(mockContactPointRepository.create).toHaveBeenCalledTimes(1);
            expect(mockContactPointRepository.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    externalSenderId: 'sender-fb-1',
                    workspace: { id: 'workspace-1' },
                    customer: { id: 'cust-1' },
                })
            );
            expect(result.created).toBe(true);
            expect(result.customerId).toBe('cust-1');
            expect(result.contactPoint.id).toBe('cp-1');
        });

        it('returns the SAME ContactPoint + customerId on subsequent calls for the same tuple', async () => {
            const existing = {
                id: 'cp-existing',
                customer: { id: 'cust-existing' },
            };
            mockContactPointRepository.findByWorkspacePlatformSender.mockResolvedValue(
                existing
            );

            const result = await service.resolveContactPoint(params);

            expect(mockCustomerRepository.create).not.toHaveBeenCalled();
            expect(mockContactPointRepository.create).not.toHaveBeenCalled();
            expect(result.created).toBe(false);
            expect(result.contactPoint).toBe(existing);
            expect(result.customerId).toBe('cust-existing');
        });

        it('does NOT merge across distinct externalSenderIds — same workspace+platform but different sender produces two lookups', async () => {
            mockContactPointRepository.findByWorkspacePlatformSender
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(null);
            mockCustomerRepository.create
                .mockResolvedValueOnce({ id: 'cust-a' })
                .mockResolvedValueOnce({ id: 'cust-b' });
            mockContactPointRepository.create
                .mockResolvedValueOnce({
                    id: 'cp-a',
                    customer: { id: 'cust-a' },
                })
                .mockResolvedValueOnce({
                    id: 'cp-b',
                    customer: { id: 'cust-b' },
                });

            const a = await service.resolveContactPoint({
                ...params,
                externalSenderId: 'sender-A',
            });
            const b = await service.resolveContactPoint({
                ...params,
                externalSenderId: 'sender-B',
            });

            expect(a.customerId).not.toBe(b.customerId);
            expect(mockCustomerRepository.create).toHaveBeenCalledTimes(2);
        });

        it.each([
            ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
            ENUM_ACCOUNT_TYPE.API_CHANNEL,
        ])(
            'records no customer for a new %s sender, who brings no name',
            async platform => {
                mockContactPointRepository.findByWorkspacePlatformSender.mockResolvedValue(
                    null
                );

                const result = await service.resolveContactPoint({
                    ...params,
                    platform,
                });

                expect(mockCustomerRepository.create).not.toHaveBeenCalled();
                expect(
                    mockContactPointRepository.create
                ).not.toHaveBeenCalled();
                expect(result).toEqual({
                    contactPoint: null,
                    customerId: null,
                    created: false,
                });
            }
        );

        it('creates the customer for an anonymous sender once asked to', async () => {
            mockContactPointRepository.findByWorkspacePlatformSender.mockResolvedValue(
                null
            );
            mockCustomerRepository.create.mockResolvedValue({ id: 'cust-w' });
            mockContactPointRepository.create.mockResolvedValue({
                id: 'cp-w',
                customer: { id: 'cust-w' },
            });

            const result = await service.resolveContactPoint({
                ...params,
                platform: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                createAnonymous: true,
            });

            expect(result.customerId).toBe('cust-w');
            expect(result.created).toBe(true);
        });
    });

    describe('ensureForConversation', () => {
        const conversation = {
            id: 'conv-1',
            senderId: 'visitor-1',
            contactPoint: null,
            account: {
                type: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                workspace: { id: 'workspace-1' },
            },
        };
        let conversationRepository: {
            findOneById: jest.Mock;
            updateEntity: jest.Mock;
        };

        beforeEach(() => {
            conversationRepository = {
                findOneById: jest.fn(),
                updateEntity: jest.fn(),
            };
            service = new CustomerService(
                mockCustomerRepository as any,
                mockContactPointRepository as any,
                {
                    get: jest.fn().mockReturnValue(conversationRepository),
                } as any
            );
        });

        it('creates the customer and links the conversation to it', async () => {
            conversationRepository.findOneById.mockResolvedValue(conversation);
            mockContactPointRepository.findByWorkspacePlatformSender.mockResolvedValue(
                null
            );
            mockContactPointRepository.createWithCustomer.mockResolvedValue({
                id: 'cp-1',
                customer: { id: 'cust-1' },
            });

            const customerId = await service.ensureForConversation('conv-1');

            expect(customerId).toBe('cust-1');
            expect(
                mockContactPointRepository.createWithCustomer
            ).toHaveBeenCalledWith(
                'workspace-1',
                ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                'visitor-1'
            );
            expect(conversationRepository.updateEntity).toHaveBeenCalledWith(
                { id: 'conv-1' },
                { contactPoint: { id: 'cp-1' } }
            );
        });

        it('links to the customer a parallel call created first', async () => {
            conversationRepository.findOneById.mockResolvedValue(conversation);
            mockContactPointRepository.findByWorkspacePlatformSender
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({
                    id: 'cp-won',
                    customer: { id: 'cust-won' },
                });
            mockContactPointRepository.createWithCustomer.mockResolvedValue(
                null
            );

            const customerId = await service.ensureForConversation('conv-1');

            expect(customerId).toBe('cust-won');
            expect(conversationRepository.updateEntity).toHaveBeenCalledWith(
                { id: 'conv-1' },
                { contactPoint: { id: 'cp-won' } }
            );
        });

        it('returns the customer already linked without creating one', async () => {
            conversationRepository.findOneById.mockResolvedValue({
                ...conversation,
                contactPoint: { id: 'cp-1', customer: { id: 'cust-1' } },
            });

            const customerId = await service.ensureForConversation('conv-1');

            expect(customerId).toBe('cust-1');
            expect(mockCustomerRepository.create).not.toHaveBeenCalled();
            expect(conversationRepository.updateEntity).not.toHaveBeenCalled();
        });

        it('returns null for an unknown conversation', async () => {
            conversationRepository.findOneById.mockResolvedValue(null);

            expect(await service.ensureForConversation('nope')).toBeNull();
        });
    });

    describe('fillCustomerNameIfEmpty', () => {
        it('writes the name when the customer.name is null/undefined', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
                name: undefined,
            });

            await service.fillCustomerNameIfEmpty('cust-1', 'Alice');

            expect(mockCustomerRepository.updateEntity).toHaveBeenCalledWith(
                { id: 'cust-1' },
                { name: 'Alice' }
            );
        });

        it('does NOT overwrite an operator-set Customer.name', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
                name: 'Operator-Chosen Name',
            });

            await service.fillCustomerNameIfEmpty(
                'cust-1',
                'Profile Name From Platform'
            );

            expect(mockCustomerRepository.updateEntity).not.toHaveBeenCalled();
        });

        it('is a no-op when the incoming name is empty', async () => {
            await service.fillCustomerNameIfEmpty('cust-1', undefined);
            await service.fillCustomerNameIfEmpty('cust-1', '');

            expect(mockCustomerRepository.findOneById).not.toHaveBeenCalled();
            expect(mockCustomerRepository.updateEntity).not.toHaveBeenCalled();
        });

        it('is a no-op when the customer does not exist', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue(null);

            await service.fillCustomerNameIfEmpty('cust-missing', 'Alice');

            expect(mockCustomerRepository.updateEntity).not.toHaveBeenCalled();
        });
    });

    describe('fillCustomerPhoneIfEmpty', () => {
        let detectAndUpsert: jest.Mock;

        beforeEach(() => {
            detectAndUpsert = jest.fn();
            service = new CustomerService(
                mockCustomerRepository as any,
                mockContactPointRepository as any,
                { get: jest.fn().mockReturnValue({ detectAndUpsert }) } as any
            );
        });

        it('saves the phone only where it is still empty, then looks for duplicates', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
                phone: null,
                workspace: { id: 'ws-1' },
            });
            mockCustomerRepository.updateRaw.mockResolvedValue(1);

            await service.fillCustomerPhoneIfEmpty('cust-1', '0901234567');

            expect(mockCustomerRepository.updateRaw).toHaveBeenCalledWith(
                { id: 'cust-1', $or: [{ phone: null }, { phone: '' }] },
                expect.objectContaining({ phone: '0901234567' })
            );
            expect(detectAndUpsert).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                customerId: 'cust-1',
                field: 'phone',
                value: '0901234567',
            });
        });

        it('leaves a phone saved at the same moment alone', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
                phone: null,
                workspace: { id: 'ws-1' },
            });
            mockCustomerRepository.updateRaw.mockResolvedValue(0);

            await service.fillCustomerPhoneIfEmpty('cust-1', '0901234567');

            expect(detectAndUpsert).not.toHaveBeenCalled();
        });

        it('leaves a phone the customer already has alone', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
                phone: '0912345678',
            });

            await service.fillCustomerPhoneIfEmpty('cust-1', '0901234567');

            expect(mockCustomerRepository.updateRaw).not.toHaveBeenCalled();
            expect(detectAndUpsert).not.toHaveBeenCalled();
        });

        it('does nothing without a phone or a customer', async () => {
            await service.fillCustomerPhoneIfEmpty('cust-1', null);
            expect(mockCustomerRepository.findOneById).not.toHaveBeenCalled();

            mockCustomerRepository.findOneById.mockResolvedValue(null);
            await service.fillCustomerPhoneIfEmpty('cust-gone', '0901234567');

            expect(mockCustomerRepository.updateRaw).not.toHaveBeenCalled();
        });
    });

    describe('updateContactPointProfile', () => {
        it('writes displaySenderName + senderAvatar + fetchedAt to the ContactPoint', async () => {
            const fetchedAt = new Date('2026-06-15T10:00:00Z');
            mockContactPointRepository.updateEntity.mockResolvedValue({});

            await service.updateContactPointProfile('cp-1', {
                displaySenderName: 'Alice',
                senderAvatar: 'data:image/jpeg;base64,xyz',
                fetchedAt,
            });

            expect(
                mockContactPointRepository.updateEntity
            ).toHaveBeenCalledWith(
                { id: 'cp-1' },
                {
                    displaySenderName: 'Alice',
                    senderAvatar: 'data:image/jpeg;base64,xyz',
                    fetchedAt,
                }
            );
        });

        it('passes a null avatar through unchanged (clears stale data)', async () => {
            mockContactPointRepository.updateEntity.mockResolvedValue({});

            await service.updateContactPointProfile('cp-1', {
                displaySenderName: 'Alice',
                senderAvatar: null,
                fetchedAt: new Date(),
            });

            const [, patch] =
                mockContactPointRepository.updateEntity.mock.calls[0];
            expect(patch.senderAvatar).toBeNull();
        });
    });

    describe('update (operator edit)', () => {
        it('round-trips all editable fields and returns the updated entity', async () => {
            const existing = { id: 'cust-1', name: 'Old' };
            const updated = {
                id: 'cust-1',
                name: 'New Name',
                phone: '+84 909 000 000',
                email: 'a@b.co',
                language: 'vi',
                notes: 'VIP customer',
                profileSummary: 'Long-time buyer',
            };
            mockCustomerRepository.findOneById.mockResolvedValue(existing);
            mockCustomerRepository.updateEntity.mockResolvedValue(updated);

            const result = await service.update('cust-1', {
                name: 'New Name',
                phone: '+84 909 000 000',
                email: 'a@b.co',
                language: 'vi',
                notes: 'VIP customer',
                profileSummary: 'Long-time buyer',
            });

            expect(mockCustomerRepository.updateEntity).toHaveBeenCalledWith(
                { id: 'cust-1' },
                expect.objectContaining({
                    name: 'New Name',
                    phone: '+84 909 000 000',
                    email: 'a@b.co',
                    language: 'vi',
                    notes: 'VIP customer',
                    profileSummary: 'Long-time buyer',
                })
            );
            expect(result).toEqual(updated);
        });

        it('throws NotFoundException when the customer does not exist', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.update('cust-missing', { name: 'x' })
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(mockCustomerRepository.updateEntity).not.toHaveBeenCalled();
        });

        it('throws NotFoundException when the update returns null (race / concurrent delete)', async () => {
            mockCustomerRepository.findOneById.mockResolvedValue({
                id: 'cust-1',
            });
            mockCustomerRepository.updateEntity.mockResolvedValue(null);

            await expect(
                service.update('cust-1', { name: 'x' })
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('mapGet / mapList', () => {
        it('mapGet returns the canonical response shape', () => {
            const dto = service.mapGet({
                id: 'cust-1',
                name: 'Alice',
                phone: '+84',
                email: 'a@b.co',
                createdAt: new Date('2026-06-15T00:00:00Z'),
            } as any);

            expect(dto.id).toBe('cust-1');
            expect(dto.name).toBe('Alice');
            expect(dto.email).toBe('a@b.co');
        });

        it('mapList preserves count', () => {
            const result = service.mapList([
                { id: 'a', createdAt: new Date() } as any,
                { id: 'b', createdAt: new Date() } as any,
            ]);
            expect(result).toHaveLength(2);
        });
    });
});
