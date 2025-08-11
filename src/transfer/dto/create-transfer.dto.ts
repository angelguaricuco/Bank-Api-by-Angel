import { IsNotEmpty, IsNumber, IsString, Min } from "class-validator";

export class CreateTransferDto {
    @IsNotEmpty()
    @IsString()
    receiverId: string;

    @IsNotEmpty()
    @IsNumber()
    @Min(0.01)
    amount: number;

}
