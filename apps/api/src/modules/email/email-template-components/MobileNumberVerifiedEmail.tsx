import { Text } from '@react-email/components';
import React from 'react';
import EmailLayout from './EmailLayout';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { mobileNumberVerifiedEmailCopy } from './mobile-number-verified-email.copy';

interface MobileNumberVerifiedEmailProps {
    name: string;
    mobileNumber: string;
    reference: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

/** Confirms a verified mobile number, like EmailVerified does for an address. */
const MobileNumberVerifiedEmail: React.FC<MobileNumberVerifiedEmailProps> = ({
    name,
    mobileNumber,
    reference,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = mobileNumberVerifiedEmailCopy(language, homeName);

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
                {copy.mobileNumber}: {mobileNumber}
            </Text>
            <Text style={EMAIL_MUTED}>
                {copy.reference}: {reference}
            </Text>
        </EmailLayout>
    );
};

export default MobileNumberVerifiedEmail;
