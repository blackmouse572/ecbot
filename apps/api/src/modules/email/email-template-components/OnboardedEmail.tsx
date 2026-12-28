import { Img, Text } from '@react-email/components';
import React from 'react';
import EmailButton from './EmailButton';
import EmailLayout from './EmailLayout';
import { EMAIL_THEME as T } from './email-theme';
import { EMAIL_BODY, EMAIL_MUTED } from './email-text.styles';
import { onboardedEmailCopy } from './onboarded-email.copy';

interface OnboardedEmailProps {
    name: string;
    workspaceName: string;
    dashboardUrl: string;
    supportEmail?: string;
    homeUrl: string;
    homeName: string;
    language?: string;
}

const ITEM: React.CSSProperties = { ...EMAIL_BODY, margin: '0 0 8px' };

/**
 * Sent once sign-up ends and the first workspace exists: the first steps,
 * a link to the dashboard, and where to report bugs and ask for features.
 */
const OnboardedEmail: React.FC<OnboardedEmailProps> = ({
    name,
    workspaceName,
    dashboardUrl,
    supportEmail,
    homeUrl,
    homeName,
    language,
}) => {
    const copy = onboardedEmailCopy(language, homeName);
    const home = homeUrl.replace(/\/+$/, '');

    return (
        <EmailLayout
            language={language}
            preview={copy.preview}
            heading={copy.heading}
            homeUrl={homeUrl}
            homeName={homeName}
            supportEmail={supportEmail}
            supportLabel={copy.support}
            signOff={copy.signOff}
        >
            <Text style={EMAIL_BODY}>{copy.greeting(name)}</Text>
            <Text style={EMAIL_BODY}>{copy.intro(workspaceName)}</Text>
            {copy.steps.map((step, index) => (
                <Text key={step.title} style={ITEM}>
                    {index + 1}. <strong>{step.title}</strong>: {step.detail}
                </Text>
            ))}
            <div style={{ margin: '24px 0' }}>
                <EmailButton href={dashboardUrl}>{copy.action}</EmailButton>
            </div>
            <Text
                style={{
                    ...ITEM,
                    fontWeight: 600,
                    color: T.fgBase,
                }}
            >
                {copy.feedbackTitle}
            </Text>
            <Text style={EMAIL_BODY}>{copy.feedbackIntro}</Text>
            <Img
                src={`${home}/${copy.feedbackImage}`}
                width="416"
                alt={copy.feedbackImageAlt}
                style={{
                    display: 'block',
                    width: '100%',
                    maxWidth: '416px',
                    height: 'auto',
                    borderRadius: '12px',
                    margin: '4px 0 16px',
                }}
            />
            {copy.feedbackItems.map(item => (
                <Text key={item.title} style={ITEM}>
                    • <strong>{item.title}</strong>: {item.detail}
                </Text>
            ))}
            <Text style={{ ...EMAIL_MUTED, marginTop: '16px' }}>
                {copy.help}
            </Text>
        </EmailLayout>
    );
};

export default OnboardedEmail;
