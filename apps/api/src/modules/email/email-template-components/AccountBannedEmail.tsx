import { Text } from '@react-email/components';
import React from 'react';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { accountBannedEmailCopy } from './account-banned-email.copy';

interface AccountBannedEmailProps {
    name: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

/** Tells a user an administrator suspended their account, and how to appeal. */
const AccountBannedEmail: React.FC<AccountBannedEmailProps> = ({
    name,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = accountBannedEmailCopy(language, homeName);

    return (
        <EmailLayout
            language={language}
            preview={copy.intro}
            heading={copy.heading}
            homeUrl={homeUrl}
            homeName={homeName}
            supportEmail={supportEmail}
            supportLabel={copy.support}
            signOff={copy.signOff}
        >
            <Text style={EMAIL_BODY}>{copy.greeting(name)}</Text>
            <Text style={EMAIL_BODY}>{copy.intro}</Text>
            <Text style={EMAIL_MUTED}>{copy.appeal}</Text>
        </EmailLayout>
    );
};

export default AccountBannedEmail;
