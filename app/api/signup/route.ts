import { NextResponse } from 'next/server';

const users: Array<{firstName: string; lastName: string; email: string}> = [];

export async function POST(request: Request){
    try{
        const body = await request.json();
        const { firstName, lastName, email } = body;

        if(!firstName || !lastName || !email){
            return NextResponse.json({ message: 'All fields are required' }, { status: 400 });
        }
        const existingUser = users.find((u) => u.email === email);
        if(existingUser){
            return NextResponse.json({ message: 'User with this email already exists' }, { status: 400 });
        } 
        const newUser = { firstName, lastName, email };
        users.push(newUser);

        console.log('Saved User:', newUser);
        console.log('All Registered Users:', users);

        return NextResponse.json({ message: 'User created successfully' }, { status: 201 });
    } catch (error) {
        return NextResponse.json({ message: 'An error occurred' }, { status: 500 });
    }
}