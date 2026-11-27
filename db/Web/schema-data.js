window.DB_SCHEMA = {
  "source": "사용자 첨부 PostgreSQL 스키마 · 33개 테이블",
  "tables": [
    {
      "name": "users",
      "columns": [
        {
          "name": "user_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "email",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "password_hash",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "phone",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "phone_verified_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "is_driver",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "is_requester",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "is_platform_admin",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'ACTIVE'::character varying CHECK (status::text = ANY (ARRAY['ACTIVE'::character varying, 'SUSPENDED'::character varying, 'WITHDRAWN'::character varying]::text[]))"
        },
        {
          "name": "withdrawn_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "terms_agreed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "terms_version",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "privacy_agreed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "privacy_version",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "token_version",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL DEFAULT 0 CHECK (token_version >= 0)"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": []
    },
    {
      "name": "drivers",
      "columns": [
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL UNIQUE"
        },
        {
          "name": "main_location",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "license_number",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "license_expiry_date",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "freight_certificate_number",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "operates_independently",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "independent_business_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "verification_status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'NOT_APPROVED'::character varying CHECK (verification_status::text = ANY (ARRAY['NOT_APPROVED'::character varying, 'APPROVED'::character varying, 'SUSPENDED'::character varying]::text[]))"
        },
        {
          "name": "verified_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "verified_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "is_drivable",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "preferred_start_time",
          "type": "time without time zone",
          "required": false,
          "primary": false,
          "definition": "time without time zone"
        },
        {
          "name": "preferred_end_time",
          "type": "time without time zone",
          "required": false,
          "primary": false,
          "definition": "time without time zone"
        },
        {
          "name": "profile_image_path",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "independent_business_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "verified_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "companies",
      "columns": [
        {
          "name": "company_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "company_name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "business_number",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL UNIQUE"
        },
        {
          "name": "representative_name",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "phone",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "business_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (business_type::text = ANY (ARRAY['SOLE_PROPRIETOR'::character varying, 'CORPORATION'::character varying]::text[]))"
        },
        {
          "name": "is_shipper",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "is_carrier",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'ACTIVE'::character varying CHECK (status::text = ANY (ARRAY['ACTIVE'::character varying, 'SUSPENDED'::character varying, 'CLOSED'::character varying]::text[]))"
        },
        {
          "name": "open_date",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "verification_status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'NOT_APPROVED'::character varying CHECK (verification_status::text = ANY (ARRAY['NOT_APPROVED'::character varying, 'APPROVED'::character varying, 'SUSPENDED'::character varying]::text[]))"
        },
        {
          "name": "verified_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "verified_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "verification_rejection_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "verified_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "company_members",
      "columns": [
        {
          "name": "company_member_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "company_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "affiliation_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (affiliation_type IS NULL OR (affiliation_type::text = ANY (ARRAY['DIRECT'::character varying, 'JIIP'::character varying]::text[])))"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'ACTIVE'::character varying, 'REJECTED'::character varying, 'LEFT'::character varying]::text[]))"
        },
        {
          "name": "requested_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "approved_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "approved_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "rejection_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "joined_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "left_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "approved_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "company_member_roles",
      "columns": [
        {
          "name": "company_member_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "role",
          "type": "character varying",
          "required": true,
          "primary": true,
          "definition": "character varying NOT NULL CHECK (role::text = ANY (ARRAY['ADMIN'::character varying, 'DISPATCHER'::character varying, 'REQUESTER'::character varying, 'DRIVER'::character varying]::text[]))"
        }
      ],
      "refs": [
        {
          "column": "company_member_id",
          "table": "company_members",
          "targetColumn": "company_member_id"
        }
      ]
    },
    {
      "name": "driver_applications",
      "columns": [
        {
          "name": "application_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "application_kind",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (application_kind::text = ANY (ARRAY['INITIAL'::character varying, 'CHANGE'::character varying, 'RENEWAL'::character varying]::text[]))"
        },
        {
          "name": "requested_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (requested_type::text = ANY (ARRAY['INDIVIDUAL'::character varying, 'COMPANY'::character varying, 'HYBRID'::character varying]::text[]))"
        },
        {
          "name": "requested_affiliation_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "business_number_input",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "carrier_business_number_input",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "main_location",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "license_number",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "license_expiry_date",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "freight_certificate_number",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "independent_business_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "company_member_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'DRAFT'::character varying CHECK (status::text = ANY (ARRAY['DRAFT'::character varying, 'PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying, 'WITHDRAWN'::character varying]::text[]))"
        },
        {
          "name": "submitted_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "reviewed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "reviewed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "rejection_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "applicant_note",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "independent_business_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "company_member_id",
          "table": "company_members",
          "targetColumn": "company_member_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "reviewed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "vehicles",
      "columns": [
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "owner_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (owner_type::text = ANY (ARRAY['USER'::character varying, 'COMPANY'::character varying]::text[]))"
        },
        {
          "name": "owner_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "owner_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "plate_number",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL UNIQUE"
        },
        {
          "name": "vehicle_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (vehicle_type::text = ANY (ARRAY['CARGO'::character varying, 'BOX'::character varying, 'WING_BODY'::character varying, 'REFRIGERATED'::character varying, 'FREEZER'::character varying, 'REFRIGERATED_WING_BODY'::character varying, 'FREEZER_WING_BODY'::character varying, 'DUAL_TEMP_BOX'::character varying, 'DUAL_TEMP_WING_BODY'::character varying]::text[]))"
        },
        {
          "name": "tonnage",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (tonnage > 0::numeric)"
        },
        {
          "name": "cargo_length_cm",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "cargo_width_cm",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "cargo_height_cm",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "has_lift",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "verification_status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'NOT_APPROVED'::character varying CHECK (verification_status::text = ANY (ARRAY['NOT_APPROVED'::character varying, 'APPROVED'::character varying, 'SUSPENDED'::character varying]::text[]))"
        },
        {
          "name": "verified_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "verified_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'AVAILABLE'::character varying CHECK (status::text = ANY (ARRAY['AVAILABLE'::character varying, 'MAINTENANCE'::character varying, 'INACTIVE'::character varying]::text[]))"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "owner_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "owner_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "verified_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "vehicle_assignments",
      "columns": [
        {
          "name": "assignment_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "company_member_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "assigned_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "ended_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "company_member_id",
          "table": "company_members",
          "targetColumn": "company_member_id"
        }
      ]
    },
    {
      "name": "vehicle_inspections",
      "columns": [
        {
          "name": "inspection_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "inspection_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "inspection_date",
          "type": "date",
          "required": true,
          "primary": false,
          "definition": "date NOT NULL"
        },
        {
          "name": "expiry_date",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "result",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (result::text = ANY (ARRAY['PASS'::character varying, 'FAIL'::character varying, 'PENDING'::character varying]::text[]))"
        },
        {
          "name": "notes",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        }
      ]
    },
    {
      "name": "verification_documents",
      "columns": [
        {
          "name": "document_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "target_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (target_type::text = ANY (ARRAY['DRIVER'::character varying, 'VEHICLE'::character varying, 'COMPANY'::character varying]::text[]))"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "application_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "document_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (document_type::text = ANY (ARRAY['DRIVER_LICENSE'::character varying, 'FREIGHT_CERTIFICATE'::character varying, 'BUSINESS_REGISTRATION'::character varying, 'TRANSPORT_LICENSE'::character varying, 'VEHICLE_REGISTRATION'::character varying, 'INSURANCE'::character varying, 'INSPECTION'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "storage_key",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "original_filename",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "mime_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "file_size_bytes",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint CHECK (file_size_bytes IS NULL OR file_size_bytes > 0)"
        },
        {
          "name": "issued_at",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "expires_at",
          "type": "date",
          "required": false,
          "primary": false,
          "definition": "date"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying]::text[]))"
        },
        {
          "name": "uploaded_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "uploaded_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "reviewed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "reviewed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "rejection_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        }
      ],
      "refs": [
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "application_id",
          "table": "driver_applications",
          "targetColumn": "application_id"
        },
        {
          "column": "uploaded_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "reviewed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "saved_locations",
      "columns": [
        {
          "name": "location_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "owner_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "owner_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "owner_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "zonecode",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "sido",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "sigungu",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (lat >= '-90'::integer::numeric AND lat <= 90::numeric)"
        },
        {
          "name": "lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (lng >= '-180'::integer::numeric AND lng <= 180::numeric)"
        },
        {
          "name": "contact_name",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "contact_phone",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "has_forklift",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "max_vehicle_tonnage",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric CHECK (max_vehicle_tonnage IS NULL OR max_vehicle_tonnage > 0::numeric)"
        },
        {
          "name": "notes",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "is_favorite",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "owner_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "owner_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "shipments",
      "columns": [
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "title",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (title IS NULL OR length(TRIM(BOTH FROM title)) > 0)"
        },
        {
          "name": "load_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'EXCLUSIVE'::character varying CHECK (load_type::text = ANY (ARRAY['EXCLUSIVE'::character varying, 'SHARED_ALLOWED'::character varying]::text[]))"
        },
        {
          "name": "vehicle_provision_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (vehicle_provision_type IS NULL OR (vehicle_provision_type::text = ANY (ARRAY['DRIVER_PROVIDED'::character varying, 'COMPANY_PROVIDED'::character varying, 'OPTIONAL'::character varying]::text[])))"
        },
        {
          "name": "group_id",
          "type": "uuid",
          "required": false,
          "primary": false,
          "definition": "uuid"
        },
        {
          "name": "trip_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'ONE_WAY'::character varying CHECK (trip_type::text = ANY (ARRAY['ONE_WAY'::character varying, 'ROUND_TRIP'::character varying]::text[]))"
        },
        {
          "name": "recurring_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "recurring_run_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "recurring_slot_no",
          "type": "integer",
          "required": false,
          "primary": false,
          "definition": "integer"
        },
        {
          "name": "request_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (request_type::text = ANY (ARRAY['PERSONAL'::character varying, 'COMPANY'::character varying]::text[]))"
        },
        {
          "name": "sender_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "sender_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "request_channel",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (request_channel::text = ANY (ARRAY['WEB'::character varying, 'PHONE'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "pickup_location_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "pickup_zonecode",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_sido",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_sigungu",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (pickup_lat >= '-90'::integer::numeric AND pickup_lat <= 90::numeric)"
        },
        {
          "name": "pickup_lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (pickup_lng >= '-180'::integer::numeric AND pickup_lng <= 180::numeric)"
        },
        {
          "name": "pickup_address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "pickup_contact_name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_contact_phone",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "pickup_memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "delivery_location_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "delivery_zonecode",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_sido",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_sigungu",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (delivery_lat >= '-90'::integer::numeric AND delivery_lat <= 90::numeric)"
        },
        {
          "name": "delivery_lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (delivery_lng >= '-180'::integer::numeric AND delivery_lng <= 180::numeric)"
        },
        {
          "name": "delivery_address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "delivery_contact_name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_contact_phone",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "delivery_memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "cargo_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (cargo_type::text = ANY (ARRAY['GENERAL_GOODS'::character varying, 'FOOD_AGRI'::character varying, 'CONSTRUCTION'::character varying, 'FURNITURE_APPLIANCE'::character varying, 'PACKAGED_MACHINERY'::character varying, 'HOUSEHOLD'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "cargo_description",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "cargo_packaging_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (cargo_packaging_type::text = ANY (ARRAY['PALLET'::character varying, 'BOX'::character varying, 'BUNDLE'::character varying, 'SACK'::character varying, 'TON_BAG'::character varying, 'DRUM'::character varying, 'ROLL'::character varying, 'CRATE'::character varying, 'UNPACKED'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "cargo_quantity",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL CHECK (cargo_quantity > 0)"
        },
        {
          "name": "cargo_weight_kg",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (cargo_weight_kg > 0::numeric)"
        },
        {
          "name": "max_onboard_weight_kg",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (max_onboard_weight_kg > 0::numeric)"
        },
        {
          "name": "cargo_volume_m3",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "cargo_temperature",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (cargo_temperature::text = ANY (ARRAY['AMBIENT'::character varying, 'CHILLED'::character varying, 'FROZEN'::character varying]::text[]))"
        },
        {
          "name": "is_fragile",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "is_non_stackable",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "keep_dry",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "excluded_cargo_confirmed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "excluded_cargo_notice_version",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (length(TRIM(BOTH FROM excluded_cargo_notice_version)) > 0)"
        },
        {
          "name": "required_vehicle_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (required_vehicle_type IS NULL OR (required_vehicle_type::text = ANY (ARRAY['CARGO'::character varying, 'BOX'::character varying, 'WING_BODY'::character varying, 'REFRIGERATED'::character varying, 'FREEZER'::character varying, 'REFRIGERATED_WING_BODY'::character varying, 'FREEZER_WING_BODY'::character varying]::text[])))"
        },
        {
          "name": "required_tonnage",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (required_tonnage = ANY (ARRAY[1.0, 1.4, 2.5, 3.5, 5.0, 8.0, 11.0, 14.0, 18.0, 25.0]))"
        },
        {
          "name": "required_vehicle_count",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL DEFAULT 1 CHECK (required_vehicle_count = 1)"
        },
        {
          "name": "distance_km",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (distance_km > 0::numeric)"
        },
        {
          "name": "requires_lift",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "requires_driver_loading",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "pickup_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "delivery_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "delivery_due_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "estimated_fare",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric CHECK (estimated_fare IS NULL OR estimated_fare >= 0::numeric)"
        },
        {
          "name": "agreed_fare",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric CHECK (agreed_fare IS NULL OR agreed_fare >= 0::numeric)"
        },
        {
          "name": "vat_included",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "payment_method",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (payment_method::text = ANY (ARRAY['RECEIPT'::character varying, 'PREPAID'::character varying, 'COD'::character varying]::text[]))"
        },
        {
          "name": "is_urgent",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'REQUESTED'::character varying CHECK (status::text = ANY (ARRAY['REQUESTED'::character varying, 'ASSIGNED'::character varying, 'PICKED_UP'::character varying, 'DELIVERED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying]::text[]))"
        },
        {
          "name": "notes",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "requested_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "payment_status",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (payment_status IS NULL OR (payment_status::text = ANY (ARRAY['WAITING'::character varying, 'PAID'::character varying]::text[])))"
        },
        {
          "name": "paid_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "payment_token",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying UNIQUE"
        }
      ],
      "refs": [
        {
          "column": "recurring_id",
          "table": "recurring_shipments",
          "targetColumn": "recurring_id"
        },
        {
          "column": "recurring_run_id",
          "table": "recurring_shipment_runs",
          "targetColumn": "recurring_run_id"
        },
        {
          "column": "recurring_id",
          "table": "recurring_shipment_runs",
          "targetColumn": "recurring_id"
        },
        {
          "column": "group_id",
          "table": "recurring_shipment_runs",
          "targetColumn": "group_id"
        },
        {
          "column": "pickup_location_id",
          "table": "saved_locations",
          "targetColumn": "location_id"
        },
        {
          "column": "delivery_location_id",
          "table": "saved_locations",
          "targetColumn": "location_id"
        },
        {
          "column": "sender_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "sender_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "shipment_applications",
      "columns": [
        {
          "name": "shipment_application_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "message",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'SELECTED'::character varying, 'REJECTED'::character varying, 'WITHDRAWN'::character varying, 'CANCELLED'::character varying]::text[]))"
        },
        {
          "name": "applied_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "reviewed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "reviewed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "rejection_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "withdrawn_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "cancelled_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "vehicle_usage_type",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying CHECK (vehicle_usage_type IS NULL OR (vehicle_usage_type::text = ANY (ARRAY['DRIVER_PROVIDED'::character varying, 'COMPANY_PROVIDED'::character varying]::text[])))"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "reviewed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "shipment_assignments",
      "columns": [
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_application_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "carrier_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "company_member_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "assigned_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'ACCEPTED'::character varying, 'DEPARTED'::character varying, 'PICKED_UP'::character varying, 'DELIVERED'::character varying, 'REJECTED'::character varying, 'CANCELLED'::character varying, 'COMPLETED'::character varying]::text[]))"
        },
        {
          "name": "assigned_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "accepted_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "departed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "picked_up_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "delivered_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "ended_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "cancellation_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        }
      ],
      "refs": [
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "shipment_application_id",
          "table": "shipment_applications",
          "targetColumn": "shipment_application_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_applications",
          "targetColumn": "shipment_id"
        },
        {
          "column": "driver_id",
          "table": "shipment_applications",
          "targetColumn": "driver_id"
        },
        {
          "column": "vehicle_id",
          "table": "shipment_applications",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "carrier_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "company_member_id",
          "table": "company_members",
          "targetColumn": "company_member_id"
        },
        {
          "column": "assigned_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "recurring_shipments",
      "columns": [
        {
          "name": "recurring_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "template_shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "repeat_days",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (repeat_days::text ~ '^(MON|TUE|WED|THU|FRI|SAT|SUN)(,(MON|TUE|WED|THU|FRI|SAT|SUN))*$'::text)"
        },
        {
          "name": "pickup_time",
          "type": "time without time zone",
          "required": true,
          "primary": false,
          "definition": "time without time zone NOT NULL"
        },
        {
          "name": "start_date",
          "type": "date",
          "required": true,
          "primary": false,
          "definition": "date NOT NULL"
        },
        {
          "name": "end_date",
          "type": "date",
          "required": true,
          "primary": false,
          "definition": "date NOT NULL"
        },
        {
          "name": "vehicle_count",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL DEFAULT 1 CHECK (vehicle_count > 0)"
        },
        {
          "name": "preferred_driver_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'ACTIVE'::character varying CHECK (status::text = ANY (ARRAY['ACTIVE'::character varying, 'PAUSED'::character varying, 'ENDED'::character varying]::text[]))"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "excluded_cargo_confirmed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "excluded_cargo_notice_version",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (length(TRIM(BOTH FROM excluded_cargo_notice_version)) > 0)"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "template_shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "preferred_driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        }
      ]
    },
    {
      "name": "recurring_shipment_runs",
      "columns": [
        {
          "name": "recurring_run_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "recurring_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "service_date",
          "type": "date",
          "required": true,
          "primary": false,
          "definition": "date NOT NULL"
        },
        {
          "name": "group_id",
          "type": "uuid",
          "required": true,
          "primary": false,
          "definition": "uuid NOT NULL"
        },
        {
          "name": "source_exception_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "planned_pickup_time",
          "type": "time without time zone",
          "required": true,
          "primary": false,
          "definition": "time without time zone NOT NULL"
        },
        {
          "name": "planned_vehicle_count",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL CHECK (planned_vehicle_count > 0)"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "recurring_id",
          "table": "recurring_shipments",
          "targetColumn": "recurring_id"
        },
        {
          "column": "source_exception_id",
          "table": "recurring_shipment_exceptions",
          "targetColumn": "exception_id"
        },
        {
          "column": "recurring_id",
          "table": "recurring_shipment_exceptions",
          "targetColumn": "recurring_id"
        },
        {
          "column": "service_date",
          "table": "recurring_shipment_exceptions",
          "targetColumn": "service_date"
        }
      ]
    },
    {
      "name": "shipment_stops",
      "columns": [
        {
          "name": "stop_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "seq",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL CHECK (seq >= 1 AND seq <= 2)"
        },
        {
          "name": "stop_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (stop_type::text = ANY (ARRAY['PICKUP'::character varying, 'DROPOFF'::character varying, 'BOTH'::character varying]::text[]))"
        },
        {
          "name": "address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "zonecode",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "sido",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "sigungu",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (lat >= '-90'::integer::numeric AND lat <= 90::numeric)"
        },
        {
          "name": "lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (lng >= '-180'::integer::numeric AND lng <= 180::numeric)"
        },
        {
          "name": "contact_name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "contact_phone",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "scheduled_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "shipment_cargo_items",
      "columns": [
        {
          "name": "cargo_item_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "name",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "description",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "weight_kg",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (weight_kg > 0::numeric)"
        },
        {
          "name": "quantity",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL CHECK (quantity > 0)"
        },
        {
          "name": "quantity_unit",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (quantity_unit::text = ANY (ARRAY['PALLET'::character varying, 'BOX'::character varying, 'BUNDLE'::character varying, 'SACK'::character varying, 'TON_BAG'::character varying, 'DRUM'::character varying, 'ROLL'::character varying, 'CRATE'::character varying, 'UNPACKED'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "pickup_stop_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "delivery_stop_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "returns_to_origin",
          "type": "boolean",
          "required": true,
          "primary": false,
          "definition": "boolean NOT NULL DEFAULT false"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "pickup_stop_id",
          "table": "shipment_stops",
          "targetColumn": "stop_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_stops",
          "targetColumn": "shipment_id"
        },
        {
          "column": "delivery_stop_id",
          "table": "shipment_stops",
          "targetColumn": "stop_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_stops",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "shipment_stop_executions",
      "columns": [
        {
          "name": "stop_execution_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "visit_role",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (visit_role::text = ANY (ARRAY['PICKUP'::character varying, 'STOP'::character varying, 'DELIVERY'::character varying, 'RETURN'::character varying]::text[]))"
        },
        {
          "name": "stop_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "arrived_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "completed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "receiver_name",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "recorded_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "stop_id",
          "table": "shipment_stops",
          "targetColumn": "stop_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_stops",
          "targetColumn": "shipment_id"
        },
        {
          "column": "recorded_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "shipment_cargo_operations",
      "columns": [
        {
          "name": "cargo_operation_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "stop_execution_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "cargo_item_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "operation_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (operation_type::text = ANY (ARRAY['LOAD'::character varying, 'UNLOAD'::character varying]::text[]))"
        },
        {
          "name": "weight_kg",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (weight_kg > 0::numeric)"
        },
        {
          "name": "quantity",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL CHECK (quantity > 0)"
        },
        {
          "name": "performed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "performed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        }
      ],
      "refs": [
        {
          "column": "stop_execution_id",
          "table": "shipment_stop_executions",
          "targetColumn": "stop_execution_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_stop_executions",
          "targetColumn": "shipment_id"
        },
        {
          "column": "cargo_item_id",
          "table": "shipment_cargo_items",
          "targetColumn": "cargo_item_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_cargo_items",
          "targetColumn": "shipment_id"
        },
        {
          "column": "performed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "recurring_shipment_offers",
      "columns": [
        {
          "name": "offer_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "offered_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "expires_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'ACCEPTED'::character varying, 'REJECTED'::character varying, 'EXPIRED'::character varying, 'CANCELLED'::character varying]::text[]))"
        },
        {
          "name": "responded_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "closed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "driver_id",
          "table": "shipment_assignments",
          "targetColumn": "driver_id"
        },
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "recurring_shipment_exceptions",
      "columns": [
        {
          "name": "exception_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "recurring_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "service_date",
          "type": "date",
          "required": true,
          "primary": false,
          "definition": "date NOT NULL"
        },
        {
          "name": "exception_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (exception_type::text = ANY (ARRAY['SKIP'::character varying, 'EXTRA'::character varying, 'OVERRIDE'::character varying]::text[]))"
        },
        {
          "name": "pickup_time",
          "type": "time without time zone",
          "required": false,
          "primary": false,
          "definition": "time without time zone"
        },
        {
          "name": "vehicle_count",
          "type": "integer",
          "required": false,
          "primary": false,
          "definition": "integer CHECK (vehicle_count IS NULL OR vehicle_count > 0)"
        },
        {
          "name": "reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "recurring_id",
          "table": "recurring_shipments",
          "targetColumn": "recurring_id"
        },
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "shipment_status_histories",
      "columns": [
        {
          "name": "history_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "target_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (target_type::text = ANY (ARRAY['SHIPMENT'::character varying, 'ASSIGNMENT'::character varying]::text[]))"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "from_status",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "to_status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "changed_by_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (changed_by_type::text = ANY (ARRAY['USER'::character varying, 'SYSTEM'::character varying]::text[]))"
        },
        {
          "name": "changed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "changed_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "changed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "settlements",
      "columns": [
        {
          "name": "settlement_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL UNIQUE"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "payee_company_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "fare_amount",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "commission_rate",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL CHECK (commission_rate >= 0::numeric AND commission_rate <= 1::numeric)"
        },
        {
          "name": "commission_amount",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "driver_payout_amount",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'PENDING'::character varying CHECK (status::text = ANY (ARRAY['PENDING'::character varying, 'CONFIRMED'::character varying, 'PAID'::character varying, 'ON_HOLD'::character varying, 'CANCELLED'::character varying]::text[]))"
        },
        {
          "name": "confirmed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "paid_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "hold_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "cancel_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "driver_id",
          "table": "shipment_assignments",
          "targetColumn": "driver_id"
        },
        {
          "column": "payee_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        }
      ]
    },
    {
      "name": "notifications",
      "columns": [
        {
          "name": "notification_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (type::text = ANY (ARRAY['APPLICATION_RECEIVED'::character varying, 'APPLICATION_SELECTED'::character varying, 'APPLICATION_REJECTED'::character varying, 'ASSIGNMENT_CANCELLED'::character varying, 'SHIPMENT_STATUS_CHANGED'::character varying, 'RECURRING_OFFER'::character varying, 'VERIFICATION_RESULT'::character varying, 'LICENSE_EXPIRING'::character varying, 'SETTLEMENT_PAID'::character varying, 'NOTICE'::character varying]::text[]))"
        },
        {
          "name": "title",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "body",
          "type": "text",
          "required": true,
          "primary": false,
          "definition": "text NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "read_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "ratings",
      "columns": [
        {
          "name": "rating_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "direction",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (direction::text = ANY (ARRAY['SHIPPER_TO_DRIVER'::character varying, 'DRIVER_TO_SHIPPER'::character varying]::text[]))"
        },
        {
          "name": "rater_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "rated_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "score",
          "type": "smallint",
          "required": true,
          "primary": false,
          "definition": "smallint NOT NULL CHECK (score >= 1 AND score <= 5)"
        },
        {
          "name": "comment",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "rater_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "rated_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "user_blocks",
      "columns": [
        {
          "name": "block_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "blocker_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "blocked_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "released_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "blocker_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "blocked_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "reports",
      "columns": [
        {
          "name": "report_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "reporter_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "reported_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "reason_code",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (reason_code::text = ANY (ARRAY['NO_SHOW'::character varying, 'LATE'::character varying, 'CARGO_DAMAGE'::character varying, 'WRONG_INFO'::character varying, 'PAYMENT'::character varying, 'ABUSE'::character varying, 'OTHER'::character varying]::text[]))"
        },
        {
          "name": "description",
          "type": "text",
          "required": true,
          "primary": false,
          "definition": "text NOT NULL CHECK (length(TRIM(BOTH FROM description)) >= 10)"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'RECEIVED'::character varying CHECK (status::text = ANY (ARRAY['RECEIVED'::character varying, 'IN_REVIEW'::character varying, 'ACTION_TAKEN'::character varying, 'DISMISSED'::character varying]::text[]))"
        },
        {
          "name": "admin_memo",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "handled_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "handled_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        }
      ],
      "refs": [
        {
          "column": "reporter_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "reported_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "handled_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "shipment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "user_sanctions",
      "columns": [
        {
          "name": "sanction_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "report_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "sanction_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (sanction_type::text = ANY (ARRAY['WARNING'::character varying, 'SUSPENSION'::character varying, 'BAN'::character varying]::text[]))"
        },
        {
          "name": "reason",
          "type": "text",
          "required": true,
          "primary": false,
          "definition": "text NOT NULL"
        },
        {
          "name": "starts_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "ends_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "revoked_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "revoked_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "revoke_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "appeal_text",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "appealed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "appeal_reply",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "appeal_replied_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        }
      ],
      "refs": [
        {
          "column": "user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "report_id",
          "table": "reports",
          "targetColumn": "report_id"
        },
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "revoked_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    },
    {
      "name": "company_vehicle_reservations",
      "columns": [
        {
          "name": "reservation_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL UNIQUE"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "starts_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "ends_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL DEFAULT LOCALTIMESTAMP"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        }
      ]
    },
    {
      "name": "company_vehicle_photos",
      "columns": [
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "image_bytes",
          "type": "bytea",
          "required": true,
          "primary": false,
          "definition": "bytea NOT NULL"
        },
        {
          "name": "content_type",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL DEFAULT LOCALTIMESTAMP"
        }
      ],
      "refs": [
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        }
      ]
    },
    {
      "name": "shipment_delivery_estimates",
      "columns": [
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "automatic_delivery_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "source",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL CHECK (source::text = ANY (ARRAY['AUTO'::character varying, 'MANUAL'::character varying]::text[]))"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        }
      ]
    },
    {
      "name": "company_vehicle_loans",
      "columns": [
        {
          "name": "loan_id",
          "type": "bigint",
          "required": true,
          "primary": true,
          "definition": "bigint GENERATED ALWAYS AS IDENTITY NOT NULL"
        },
        {
          "name": "shipment_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "reservation_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "shipment_assignment_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint UNIQUE"
        },
        {
          "name": "vehicle_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "driver_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "owner_company_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "created_by_user_id",
          "type": "bigint",
          "required": true,
          "primary": false,
          "definition": "bigint NOT NULL"
        },
        {
          "name": "handover_address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "handover_detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "handover_lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "handover_lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "return_address",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL"
        },
        {
          "name": "return_detail_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "return_lat",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "return_lng",
          "type": "numeric",
          "required": true,
          "primary": false,
          "definition": "numeric NOT NULL"
        },
        {
          "name": "return_contact_name",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "return_contact_phone",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "return_instructions",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "return_from_address",
          "type": "character varying",
          "required": false,
          "primary": false,
          "definition": "character varying"
        },
        {
          "name": "return_from_lat",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "return_from_lng",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "return_waypoints",
          "type": "jsonb",
          "required": true,
          "primary": false,
          "definition": "jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(return_waypoints) = 'array'::text)"
        },
        {
          "name": "return_distance_km",
          "type": "numeric",
          "required": false,
          "primary": false,
          "definition": "numeric"
        },
        {
          "name": "return_duration_seconds",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "return_buffer_minutes",
          "type": "integer",
          "required": true,
          "primary": false,
          "definition": "integer NOT NULL DEFAULT 0"
        },
        {
          "name": "planned_handover_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL"
        },
        {
          "name": "automatic_return_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "manual_return_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "expected_return_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone DEFAULT COALESCE(manual_return_at, automatic_return_at)"
        },
        {
          "name": "return_due_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "handed_over_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_started_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_reported_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_reported_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "returned_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_confirmed_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "return_confirmed_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "return_hold_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "status",
          "type": "character varying",
          "required": true,
          "primary": false,
          "definition": "character varying NOT NULL DEFAULT 'RESERVED'::character varying CHECK (status::text = ANY (ARRAY['RESERVED'::character varying, 'IN_USE'::character varying, 'RETURNING'::character varying, 'RETURN_PENDING'::character varying, 'RETURNED'::character varying, 'CANCELLED'::character varying]::text[]))"
        },
        {
          "name": "cancelled_at",
          "type": "timestamp without time zone",
          "required": false,
          "primary": false,
          "definition": "timestamp without time zone"
        },
        {
          "name": "cancelled_by_user_id",
          "type": "bigint",
          "required": false,
          "primary": false,
          "definition": "bigint"
        },
        {
          "name": "cancellation_reason",
          "type": "text",
          "required": false,
          "primary": false,
          "definition": "text"
        },
        {
          "name": "created_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL DEFAULT LOCALTIMESTAMP"
        },
        {
          "name": "updated_at",
          "type": "timestamp without time zone",
          "required": true,
          "primary": false,
          "definition": "timestamp without time zone NOT NULL DEFAULT LOCALTIMESTAMP"
        }
      ],
      "refs": [
        {
          "column": "shipment_id",
          "table": "shipments",
          "targetColumn": "shipment_id"
        },
        {
          "column": "reservation_id",
          "table": "company_vehicle_reservations",
          "targetColumn": "reservation_id"
        },
        {
          "column": "shipment_assignment_id",
          "table": "shipment_assignments",
          "targetColumn": "shipment_assignment_id"
        },
        {
          "column": "vehicle_id",
          "table": "vehicles",
          "targetColumn": "vehicle_id"
        },
        {
          "column": "driver_id",
          "table": "drivers",
          "targetColumn": "driver_id"
        },
        {
          "column": "owner_company_id",
          "table": "companies",
          "targetColumn": "company_id"
        },
        {
          "column": "created_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "return_reported_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "return_confirmed_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        },
        {
          "column": "cancelled_by_user_id",
          "table": "users",
          "targetColumn": "user_id"
        }
      ]
    }
  ]
};
