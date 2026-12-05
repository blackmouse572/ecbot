import { Text } from '@react-email/components';
import React from 'react';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { emailVerifiedCopy } from './email-verified.copy';

interface EmailVerifiedProps {
    name: string;
    reference: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

/**
 * Confirms a verified address. Never shows a code: this lands after the code
 * has already been used, so a code-shaped body only confuses the reader.
 */
const EmailVerified: React.FC<EmailVerifiedProps> = ({
    name,
    reference,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = emailVerifiedCopy(language, homeName);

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
            <Text style={EMAIL_MUTED}>
                {copy.reference}: {reference}
            </Text>
        </EmailLayout>
    );
};

export default EmailVerified;
