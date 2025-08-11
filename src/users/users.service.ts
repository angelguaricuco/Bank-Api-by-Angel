import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { User } from './entities/user.entity';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User)
    private userModel: typeof User,
  ) { }

  async register(createUserDto: CreateUserDto) {
    // Validar email único
    const existingUser = await this.userModel.findOne({ where: { email: createUserDto.email } });
    if (existingUser) {
      throw new BadRequestException('El correo ya está registrado');
    }

    // Encriptar contraseña
    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    // Generar número de cuenta único
    const accountNumber = await this.generateUniqueAccountNumber();

    // Crear usuario
    const user = await this.userModel.create({
      name: createUserDto.name,
      email: createUserDto.email,
      password: hashedPassword,
      accountNumber,
      balance: 0.0,
    });


    await this.sendWelcomeEmail(user.email, user.name, accountNumber);


    const { password, ...result } = user.toJSON();
    return result;
  }

  async sendWelcomeEmail(email: string, name: string, accountNumber: string) {

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER || 'tu-correo@gmail.com',
        pass: process.env.SMTP_PASS || 'tu-contraseña',
      },
    });

    await transporter.sendMail({
      from: 'Banco API <no-reply@banco.com>',
      to: email,
      subject: 'Bienvenido a Banco API',
      text: `Hola ${name}, tu cuenta ha sido creada exitosamente. Tu número de cuenta es: ${accountNumber}`,
    });
  }

  private async generateUniqueAccountNumber(): Promise<string> {
    let isUnique = false;
    let generatedNumber = '';

    while (!isUnique) {
      // Generar un número de cuenta de 10 dígitos con prefijo y checksum
      const prefix = '21'; // Prefijo del banco
      const random = Math.floor(Math.random() * 9999999).toString().padStart(7, '0');
      const base = prefix + random;
      // Algoritmo simple de checksum (Luhn)
      let sum = 0;
      for (let i = 0; i < base.length; i++) {
        let digit = parseInt(base[i]);
        if (i % 2 === 0) {
          digit *= 2;
          if (digit > 9) digit -= 9;
        }
        sum += digit;
      }
      const checksum = ((Math.ceil(sum / 10) * 10) - sum).toString();
      generatedNumber = base + checksum;

      // Verificar que sea único
      const existingAccount = await this.userModel.findOne({
        where: { accountNumber: generatedNumber }
      });
      if (!existingAccount) {
        isUnique = true;
      }
    }

    return generatedNumber;
  }

  async login(loginUserDto: LoginUserDto) {

    const user = await this.userModel.findOne({ where: { email: loginUserDto.email } });
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }


    const isMatch = await bcrypt.compare(loginUserDto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Credenciales inválidas');
    }


    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      accountNumber: user.accountNumber,
    };
    const token = jwt.sign(payload, process.env.JWT_SECRET || 'secret', {
      expiresIn: '1d',
    });

    return {
      access_token: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        accountNumber: user.accountNumber,
        balance: user.balance,
      },
    };
  }

  async findUserAuthenticated(userPayload: any) {

    const user = await this.userModel.findByPk(userPayload.sub);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }
    const { password, ...result } = user.toJSON();
    return result;
  }
}
