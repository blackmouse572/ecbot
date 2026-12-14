import { Text } from '@react-email/components';
import React from 'react';
import EmailButton from './EmailButton';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { handoffEmailCopy } from './handoff-email.copy';
import { EMAIL_THEME as T } from './email-theme';

interface HandoffEmailProps {
    chatbotName: string;
    workspaceName: string;
    reason: string;
    tagName?: string;
    conversationUrl: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
    /** What staff read instead of the whole chat (handoffs only). */
    brief?: {
        needs: string;
        given: string;
        promised: string;
        unanswered: string[];
    };
}

/**
 * A conversation was handed to a person, or a customer got a notify-only tag:
 * tell the team and link to it.
 */
const HandoffEmail: React.FC<HandoffEmailProps> = ({
    chatbotName,
    workspaceName,
    reason,
    tagName,
    conversationUrl,
    supportEmail,
    homeUrl,
    homeName,
    language,
    brief,
}) => {
    const copy = handoffEmailCopy(language, homeName);
    // A notify-only tag (#288): no handoff, the assistant keeps replying.
    const notice = reason === 'tag_notice' && tagName ? copy.notice : null;
    const summary = notice
        ? notice.intro(chatbotName, tagName as string)
        : copy.reason(reason);

    return (
        <EmailLayout
            language={language}
            preview={summary}
            heading={notice ? notice.heading : copy.heading}
            homeUrl={homeUrl}
            homeName={homeName}
            supportEmail={supportEmail}
            supportLabel={copy.support}
            signOff={copy.signOff}
        >
            {notice ? (
                <>
                    <Text style={{ ...EMAIL_BODY, fontWeight: 500 }}>
                        {summary}
                    </Text>
                    <Text style={EMAIL_BODY}>{notice.body}</Text>
                </>
            ) : (
                <>
                    <Text style={EMAIL_BODY}>{copy.intro(chatbotName)}</Text>
                    <Text style={{ ...EMAIL_BODY, fontWeight: 500 }}>
                        {summary}
                    </Text>
                    <Text style={EMAIL_BODY}>{copy.paused}</Text>
                    {brief && <BriefRows brief={brief} copy={copy} />}
                </>
            )}
            <div style={{ margin: '24px 0' }}>
                <EmailButton href={conversationUrl}>{copy.action}</EmailButton>
            </div>
            <Text style={EMAIL_MUTED}>{copy.why(workspaceName)}</Text>
        </EmailLayout>
    );
};

const LABEL: React.CSSProperties = {
    ...EMAIL_MUTED,
    margin: '0 0 2px',
};

/** One labelled line per part of the brief; empty parts are left out. */
const BriefRows: React.FC<{
    brief: NonNullable<HandoffEmailProps['brief']>;
    copy: ReturnType<typeof handoffEmailCopy>;
}> = ({ brief, copy }) => {
    const rows = [
        [copy.brief.needs, brief.needs],
        [copy.brief.given, brief.given],
        [copy.brief.promised, brief.promised],
        [copy.brief.unanswered, brief.unanswered.join('\n')],
    ].filter(([, value]) => value);
    return (
        <div
            style={{
                border: `1px solid ${T.borderBase}`,
                borderRadius: T.radius,
                padding: '4px 16px',
                margin: '16px 0 0',
            }}
        >
            {rows.map(([label, value]) => (
                <div key={label} style={{ padding: '10px 0' }}>
                    <Text style={LABEL}>{label}</Text>
                    <Text
                        style={{
                            ...EMAIL_BODY,
                            margin: 0,
                            whiteSpace: 'pre-line',
                        }}
                    >
                        {value}
                    </Text>
                </div>
            ))}
            <Text style={{ ...EMAIL_MUTED, margin: '4px 0 10px' }}>
                {copy.brief.note}
            </Text>
        </div>
    );
};

export default HandoffEmail;
