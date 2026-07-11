import { Transform } from 'class-transformer';
import { IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class JoinChatDto {
  @Transform(trim)
  @IsString()
  @Length(2, 20, { message: '닉네임은 2~20자로 입력해주세요.' })
  @Matches(/^[\p{L}\p{N}_ -]+$/u, {
    message: '닉네임에는 문자, 숫자, 공백, -, _만 사용할 수 있어요.',
  })
  nickname!: string;

  @Transform(trim)
  @IsString()
  @Length(8, 80)
  sessionId!: string;
}

export class SendMessageDto {
  @Transform(trim)
  @IsString()
  @Length(8, 80)
  clientId!: string;

  @Transform(trim)
  @IsString()
  @MaxLength(500, { message: '메시지는 500자까지 보낼 수 있어요.' })
  @Matches(/\S/u, { message: '메시지를 입력해주세요.' })
  content!: string;
}
