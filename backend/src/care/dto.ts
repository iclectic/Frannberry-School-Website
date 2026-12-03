import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateNoteDto {
  @IsUUID()
  studentId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body: string;
}

export class CreateCollectionDto {
  @IsUUID()
  studentId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  adultName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  relationship: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}
