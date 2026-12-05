import { Text } from '@react-email/components';
import React from 'react';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { changePasswordEmailCopy } from './change-password-email.copy';

interface ChangePasswordEmailProps {
    name: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

/** Tells a user their password changed; never shows the password itself. */
const ChangePasswordEmail: React.FC<ChangePasswordEmailProps> = ({
    name,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = changePasswordEmailCopy(language, homeName);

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
            <Text style={EMAIL_MUTED}>{copy.warning}</Text>
        </EmailLayout>
    );
};

export default ChangePasswordEmail;
