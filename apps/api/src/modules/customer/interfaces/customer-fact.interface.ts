import { ENUM_CUSTOMER_FACT_KIND } from '../enums/customer-fact.enum';

/** What the classifier is told the shop remembers (apps/ai `ClassifierFact`). */
export interface ICustomerFactClassifierInput {
    current_facts: {
        id: string;
        kind: ENUM_CUSTOMER_FACT_KIND;
        text: string;
        // Staff wrote or edited it: the classifier never changes it.
        locked: boolean;
    }[];
    // Texts of facts staff deleted: never added back.
    removed_facts: string[];
}

/** One change the classifier returns (apps/ai `FactChange`). */
export interface ICustomerFactChange {
    action: 'add' | 'update' | 'remove';
    fact_id?: string;
    kind: ENUM_CUSTOMER_FACT_KIND;
    text: string;
    message_index: number;
}
