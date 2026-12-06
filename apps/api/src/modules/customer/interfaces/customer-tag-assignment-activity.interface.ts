import { CustomerTagAssignmentEntity } from '../repository/entities/customer-tag-assignment.entity';
import { CustomerTagEntity } from '../repository/entities/customer-tag.entity';

/** What the caller needs to log an apply/remove activity with real names. */
export interface ICustomerTagAssignmentActivity {
    assignment?: CustomerTagAssignmentEntity;
    tag?: CustomerTagEntity | null;
    customerName?: string;
    tagName?: string;
    /** False when the pair was already untagged (a no-op). */
    removed?: boolean;
}
