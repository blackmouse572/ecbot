import { Text } from '@react-email/components';
import React from 'react';
import EmailButton from './EmailButton';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { marketingPostFailedEmailCopy } from './marketing-post-failed-email.copy';

interface MarketingPostFailedEmailProps {
    name: string;
    accounts: string;
    postText: string;
    postsUrl: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

/** A scheduled or Post now post failed on some accounts: which, and where to retry. */
const MarketingPostFailedEmail: React.FC<MarketingPostFailedEmailProps> = ({
    name,
    accounts,
    postText,
    postsUrl,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = marketingPostFailedEmailCopy(language, homeName);

    return (
        <EmailLayout
            language={language}
            preview={copy.subject(accounts)}
            heading={copy.heading}
            homeUrl={homeUrl}
            homeName={homeName}
            supportEmail={supportEmail}
            supportLabel={copy.support}
            signOff={copy.signOff}
        >
            <Text style={EMAIL_BODY}>{copy.greeting(name)}</Text>
            <Text style={EMAIL_BODY}>{copy.intro(accounts)}</Text>
            <Text
                style={{
                    ...EMAIL_MUTED,
                    borderLeft: '3px solid #e4e4e7',
                    paddingLeft: '12px',
                }}
            >
                {postText}
            </Text>
            <Text style={EMAIL_BODY}>{copy.next}</Text>
            <div style={{ margin: '24px 0' }}>
                <EmailButton href={postsUrl}>{copy.action}</EmailButton>
            </div>
        </EmailLayout>
    );
};

export default MarketingPostFailedEmail;
