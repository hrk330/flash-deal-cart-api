import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CancelReservationDto {
  @ApiProperty({ example: 'user-123', description: 'User identifier' })
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
