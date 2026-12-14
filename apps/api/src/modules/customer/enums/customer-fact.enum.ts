/** What a remembered fact ("Ghi nhớ") is about. Allergies and diet come first everywhere. */
export enum ENUM_CUSTOMER_FACT_KIND {
    ALLERGY_DIET = 'ALLERGY_DIET',
    PREFERENCE = 'PREFERENCE',
    COMPANION = 'COMPANION',
    CONTACT = 'CONTACT',
    OTHER = 'OTHER',
}

/**
 * Who wrote the fact. The classifier never changes or removes a STAFF fact,
 * so an edit by staff locks it.
 */
export enum ENUM_CUSTOMER_FACT_SOURCE {
    CLASSIFIER = 'CLASSIFIER',
    STAFF = 'STAFF',
}
