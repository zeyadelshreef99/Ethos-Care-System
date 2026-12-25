import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CASE_PRIORITIES } from '../../cases/dto/create-case.dto';

export class JoinVisitDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MaxLength(30)
  phone!: string;
}

export class SubmitVisitCaseDto {
  @IsUUID()
  submissionId!: string;

  @IsISO8601({ strict: true })
  writtenAt!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  applicantName!: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  nationalId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  caseType!: string;

  @IsIn(CASE_PRIORITIES)
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  location?: string;

  @IsString()
  @IsOptional()
  @MaxLength(5000)
  description?: string;

  @IsObject()
  formData!: Record<string, unknown>;
}
