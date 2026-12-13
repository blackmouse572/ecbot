import {
    Embedded,
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
} from '@mikro-orm/postgresql';
import { Exclude } from 'class-transformer';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { AwsS3Entity } from 'src/modules/aws/repository/entities/aws.s3.entity';
import { CountryEntity } from 'src/modules/country/repository/entities/country.entity';
import { RoleEntity } from 'src/modules/role/repository/entities/role.entity';
import {
    ENUM_USER_GENDER,
    ENUM_USER_SIGN_UP_FROM,
    ENUM_USER_STATUS,
} from 'src/modules/user/enums/user.enum';
import { UserMobileNumberEntity } from 'src/modules/user/repository/entities/user.mobile-number.entity';
import { UserVerificationEntity } from 'src/modules/user/repository/entities/user.verification.entity';

export const UserTableName = 'users';

@Entity({ tableName: UserTableName })
@Index({ properties: ['name'] })
export class UserEntity extends DatabaseEntityBase {
    @Property({ type: 'varchar', length: 100 })
    name: string;

    @Property({ type: 'varchar', length: 50, unique: true, nullable: true })
    username?: string;

    @Embedded(() => UserMobileNumberEntity, { nullable: true })
    mobileNumber?: UserMobileNumberEntity;

    @Embedded(() => UserVerificationEntity, {
        nullable: true,
    })
    @Exclude()
    verification?: UserVerificationEntity;

    @Property({ type: 'varchar', length: 100, unique: true })
    email: string;

    @ManyToOne(() => RoleEntity)
    role: RoleEntity;

    // `hidden` keeps the secrets out of `JSON.stringify` (MikroORM's toJSON),
    // which is what runs on a raw entity such as a populated `owner` or
    // `sender`. `@Exclude` only works through class-transformer, and nothing
    // here runs that on every response.
    @Property({ type: 'varchar', hidden: true })
    @Exclude()
    password: string;

    @Property({ type: 'timestamptz' })
    @Exclude()
    passwordExpired: Date;

    @Property({ type: 'timestamptz' })
    @Exclude()
    passwordCreated: Date;

    @Property({ type: 'integer', default: 0 })
    passwordAttempt: number;

    @Property({ type: 'timestamptz' })
    signUpDate: Date;

    @Enum(() => ENUM_USER_SIGN_UP_FROM)
    signUpFrom: ENUM_USER_SIGN_UP_FROM;

    // Consent record: when the user accepted the Terms of Service and Privacy
    // Policy, and which version. Null for users created before it was recorded.
    @Property({ type: 'timestamptz', nullable: true })
    termsAcceptedAt?: Date;

    // Last authenticated request, stamped with the session's throttled
    // lastActiveAt. Null for users who never signed in. Not indexed: it
    // changes every few minutes per active user, and an index on it turns
    // each of those writes into a full (non-HOT) row update. The admin Users
    // list sorts by it by default, so that list sorts in memory: free at prod's
    // 10 users (Nov 2026). Re-add the index only if that list gets slow.
    @Property({ type: 'timestamptz', nullable: true })
    lastSeenAt?: Date;

    @Property({ type: 'varchar', length: 20, nullable: true })
    termsVersion?: string;

    @Property({ type: 'varchar', hidden: true })
    @Exclude()
    salt: string;

    @Enum(() => ENUM_USER_STATUS)
    status: ENUM_USER_STATUS = ENUM_USER_STATUS.ACTIVE;

    @Embedded(() => AwsS3Entity, { nullable: true })
    photo?: AwsS3Entity;

    @Enum({
        items: () => ENUM_USER_GENDER,
        nullable: true,
        default: ENUM_USER_GENDER.MALE,
    })
    gender?: ENUM_USER_GENDER;

    @ManyToOne(() => CountryEntity)
    country: CountryEntity;

    @Property({ type: 'varchar', nullable: true })
    avatar?: string;

    @Property({ type: 'boolean', default: false })
    mfaEnabled: boolean = false;

    // TOTP secrets, envelope-encrypted (AES-256-GCM). The pending one waits
    // for its first code before it replaces mfaSecret.
    @Property({ type: 'text', nullable: true, hidden: true })
    @Exclude()
    mfaSecret?: string | null;

    @Property({ type: 'text', nullable: true, hidden: true })
    @Exclude()
    mfaPendingSecret?: string | null;

    // SHA-256 hashes of the unused recovery codes.
    @Property({ type: 'jsonb', nullable: true, hidden: true })
    @Exclude()
    mfaRecoveryCodes?: string[] | null;

    // Last accepted TOTP time step, so a code can't be replayed.
    @Property({ type: 'integer', nullable: true, hidden: true })
    @Exclude()
    mfaLastTimeStep?: number | null;

    /** Email me when a customer is handed over to a person. */
    @Property({ type: 'boolean', default: true })
    handoffEmails: boolean = true;

    public get isEmailVerified(): boolean {
        return this.verification.email;
    }

    public get isMobileNumberVerified(): boolean {
        return this.verification.mobileNumber;
    }
}

export type UserDoc = UserEntity;
export type IUserDoc = UserEntity;
