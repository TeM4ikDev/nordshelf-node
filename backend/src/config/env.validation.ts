import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBooleanString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MinLength,
  Min,
  validateSync,
  ValidateIf,
} from 'class-validator';
import { MIN_JWT_SECRET_LENGTH } from './app.config';

const ENVIRONMENTS = ['development', 'test', 'production'];
const MAX_PORT = 65_535;

const toNumber = ({ value }: { value: unknown }): unknown => (value === undefined || value === '' ? undefined : Number(value));

export class EnvironmentVariables {
  @IsOptional()
  @IsIn(ENVIRONMENTS)
  NODE_ENV?: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PORT)
  PORT?: number;

  @IsString()
  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL must be a PostgreSQL connection string' })
  DATABASE_URL: string;

  @IsString()
  @MinLength(MIN_JWT_SECRET_LENGTH)
  JWT_SECRET: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  JWT_ACCESS_TTL_SECONDS?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  JWT_REFRESH_TTL_SECONDS?: number;

  @IsUrl({ require_tld: false })
  CLIENT_URL: string;

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @IsString()
  @IsNotEmpty()
  SMTP_HOST: string;

  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(MAX_PORT)
  SMTP_PORT: number;

  @IsString()
  @IsNotEmpty()
  SMTP_FROM: string;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @ValidateIf((variables: EnvironmentVariables) => Boolean(variables.SMTP_USER))
  @IsString()
  @IsNotEmpty({ message: 'SMTP_PASSWORD is required when SMTP_USER is set' })
  SMTP_PASSWORD?: string;

  @IsOptional()
  @IsBooleanString()
  SMTP_SECURE?: string;

  @IsOptional()
  @IsString()
  STRIPE_SECRET_KEY?: string;

  @ValidateIf((variables: EnvironmentVariables) => Boolean(variables.STRIPE_SECRET_KEY))
  @IsString()
  @IsNotEmpty({ message: 'STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set' })
  STRIPE_WEBHOOK_SECRET?: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  ORDER_PAYMENT_WINDOW_MINUTES?: number;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(0)
  ORDER_PAYMENT_MARGIN_SECONDS?: number;

  @IsOptional()
  @IsBooleanString()
  ORDER_DEMO_DELIVERY?: string;

  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(1)
  ORDER_DEMO_STAGE_SECONDS?: number;
}

export const validateEnv = (config: Record<string, unknown>): Record<string, unknown> => {
  const variables = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(variables, { skipMissingProperties: false });

  if (errors.length > 0) {
    const problems = errors.flatMap((error) => Object.values(error.constraints ?? {}).map((message) => `  - ${message}`));
    throw new Error(`Invalid environment:\n${problems.join('\n')}`);
  }
  return config;
};
