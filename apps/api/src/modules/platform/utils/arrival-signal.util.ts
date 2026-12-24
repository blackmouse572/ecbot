import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import { ICustomerArrivalSignal } from '@app/modules/customer/interfaces/customer-arrival.interface';
import { compact } from '@app/modules/customer/utils/customer-arrival.util';
import {
    PlatformReferral,
    PlatformWebhookEvent,
} from '../interfaces/platform-adapter.interface';

/**
 * "Khách đến từ": what an inbound event says about how the customer got
 * here, strongest signal first: an ad, a link code, a post they replied
 * under, a story. Undefined when it says nothing.
 */
export function arrivalSignal(
    event: PlatformWebhookEvent
): ICustomerArrivalSignal | undefined {
    const referral = event.referral;
    if (referral?.source === 'ad') return adArrival(referral);

    const ref = referral?.code ?? referral?.ref;
    if (ref)
        return {
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.LINK,
            key: ref.toLowerCase(),
            label: ref,
        };

    if (referral?.post) {
        const { id, title, url } = referral.post;
        return {
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.POST,
            key: id,
            label: title,
            detail: compact({ postId: id, url }),
        };
    }

    const replyTo = event.replyTo;
    if (replyTo?.kind === 'post') {
        const postId = replyTo.rootExternalId ?? replyTo.externalMessageId;
        return {
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.POST,
            key: postId,
            detail: { postId },
        };
    }
    if (replyTo?.kind === 'story') return story('reply');
    if (event.attachments?.some(a => a.type === 'story'))
        return story('mention');
    return undefined;
}

function adArrival(referral: PlatformReferral): ICustomerArrivalSignal {
    const ad = referral.ad ?? {};
    return {
        kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
        // Meta sends an ad id; without one, the post or title still groups.
        key: referral.adId ?? ad.postId ?? ad.title ?? 'ad',
        label: ad.title,
        detail: compact({
            adId: referral.adId,
            photoUrl: ad.photoUrl,
            videoUrl: ad.videoUrl,
            postId: ad.postId,
            productId: ad.productId,
            url: ad.url,
        }),
    };
}

function story(kind: 'reply' | 'mention'): ICustomerArrivalSignal {
    return {
        kind: ENUM_CUSTOMER_ARRIVAL_KIND.STORY,
        key: kind,
        detail: { story: kind },
    };
}
