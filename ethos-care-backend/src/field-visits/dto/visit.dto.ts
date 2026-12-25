import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateVisitDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  place?: string;

  @IsISO8601({ strict: true })
  endsAt!: string;
}

export class UpdateVisitDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  @MaxLength(120)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  place?: string;

  @IsISO8601({ strict: true })
  @IsOptional()
  endsAt?: string;
}
